import {
  BadGatewayException,
  BadRequestException,
  HttpException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  PayloadTooLargeException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  SegmentationClusterCount,
  SegmentationClusterInfo,
  SegmentationMlClientService,
  SegmentationModelInfo,
  SegmentationPredictResponse,
  SegmentationSkippedRow,
} from './segmentation-ml-client.service';
import {
  SEGMENTATION_INSERT_CHUNK_SIZE,
  SEGMENTATION_MAX_UPLOAD_BYTES,
  SEGMENTATION_TRANSACTION_TIMEOUT_MS,
} from './segmentation.constants';
import { ListCustomersQueryDto, ListRunsQueryDto } from './dto/segmentation-query.dto';
import {
  PaginatedResponse,
  SegmentationClusterStatistics,
  SegmentationCustomerItem,
  SegmentationRunListItem,
  SegmentationRunSummary,
} from './dto/segmentation-response.dto';

export interface UploadedCsvFile {
  originalname: string;
  mimetype?: string;
  size: number;
  buffer: Buffer;
}

export interface SegmentationClustersResult {
  /** 'model' = fresh from the AI service, 'database' = last synchronized copy (AI service unavailable). */
  source: 'model' | 'database';
  clusters: Record<string, unknown>[];
}

@Injectable()
export class SegmentationService {
  private readonly logger = new Logger(SegmentationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mlClient: SegmentationMlClientService,
  ) {}

  getModelInfo(): Promise<SegmentationModelInfo> {
    return this.mlClient.getModelInfo();
  }

  /**
   * Cluster definitions from the AI model. They are also upserted into SegmentationCluster so the
   * last known definitions remain available when the AI service is down.
   */
  async getClusters(): Promise<SegmentationClustersResult> {
    try {
      const info = await this.mlClient.getModelInfo();
      if (!Array.isArray(info?.clusters)) {
        throw new BadGatewayException({ message: 'Segmentation service returned no cluster definitions' });
      }
      await this.syncClusters(info.clusters);
      return { source: 'model', clusters: info.clusters };
    } catch (err) {
      if (err instanceof ServiceUnavailableException) {
        const stored = await this.db(
          () => this.prisma.segmentationCluster.findMany({ orderBy: { clusterNumber: 'asc' } }),
          'Failed to read stored cluster definitions',
        );
        if (stored.length > 0) {
          return {
            source: 'database',
            clusters: stored.map((row) => row.metadata as Record<string, unknown>),
          };
        }
      }
      throw err;
    }
  }

  async listRuns(query: ListRunsQueryDto): Promise<PaginatedResponse<SegmentationRunListItem>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const [rows, total] = await this.db(
      () =>
        Promise.all([
          this.prisma.segmentationRun.findMany({
            orderBy: { createdAt: 'desc' },
            skip: (page - 1) * limit,
            take: limit,
            select: {
              id: true,
              modelName: true,
              inputType: true,
              sourceFilename: true,
              snapshotDate: true,
              rowsRead: true,
              customersScored: true,
              customersSkipped: true,
              clusterCounts: true,
              createdAt: true,
            },
          }),
          this.prisma.segmentationRun.count(),
        ]),
      'Failed to read segmentation runs',
    );

    return {
      data: rows.map((row) => ({
        id: row.id,
        modelName: row.modelName,
        inputType: row.inputType,
        sourceFilename: row.sourceFilename,
        snapshotDate: this.formatDate(row.snapshotDate),
        rowsRead: row.rowsRead,
        customersScored: row.customersScored,
        customersSkipped: row.customersSkipped,
        clusterCounts: row.clusterCounts as unknown as SegmentationClusterCount[],
        createdAt: row.createdAt,
      })),
      meta: this.paginationMeta(page, limit, total),
    };
  }

  async getRunSummary(id: string): Promise<SegmentationRunSummary> {
    const run = await this.db(
      () => this.prisma.segmentationRun.findUnique({ where: { id } }),
      'Failed to read the segmentation run',
    );
    if (!run) {
      throw new NotFoundException(`Segmentation run '${id}' was not found`);
    }
    return this.buildSummary(run);
  }

  async listCustomers(
    id: string,
    query: ListCustomersQueryDto,
  ): Promise<PaginatedResponse<SegmentationCustomerItem>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 50;

    const run = await this.db(
      () => this.prisma.segmentationRun.findUnique({ where: { id }, select: { id: true } }),
      'Failed to read the segmentation run',
    );
    if (!run) {
      throw new NotFoundException(`Segmentation run '${id}' was not found`);
    }

    const where: Prisma.CustomerSegmentWhereInput = { runId: id };
    if (query.cluster !== undefined) {
      where.clusterNumber = query.cluster;
    }
    if (query.search) {
      where.customerId = { contains: query.search, mode: 'insensitive' };
    }

    const [rows, total] = await this.db(
      () =>
        Promise.all([
          this.prisma.customerSegment.findMany({
            where,
            orderBy: [{ customerId: 'asc' }, { id: 'asc' }],
            skip: (page - 1) * limit,
            take: limit,
          }),
          this.prisma.customerSegment.count({ where }),
        ]),
      'Failed to read customer segments',
    );

    return {
      data: rows.map((row) => ({
        id: row.id,
        customerId: row.customerId,
        clusterNumber: row.clusterNumber,
        clusterLabel: row.clusterLabel,
        recencyDays: row.recencyDays,
        frequency: row.frequency,
        monetary: row.monetary,
        tenureDays: row.tenureDays,
        country: row.country,
      })),
      meta: this.paginationMeta(page, limit, total),
    };
  }

  /**
   * Scores an uploaded CSV with the AI service and saves the run plus every customer prediction.
   * Nothing is saved when the AI service fails, and the save is all-or-nothing.
   */
  async predictFromUpload(file: UploadedCsvFile, snapshotDate?: string): Promise<SegmentationRunSummary> {
    this.validateFile(file);
    if (snapshotDate) {
      this.validateSnapshotDate(snapshotDate);
    }

    const result = await this.mlClient.predictCsv(file.buffer, snapshotDate || undefined);
    const rows = this.toCustomerRows(result);

    // Keep the stored cluster definitions current; a failure here must not lose a finished prediction.
    await this.trySyncClustersFromModel();

    const run = await this.db(
      () =>
        this.prisma.$transaction(
          async (tx) => {
            const created = await tx.segmentationRun.create({
              data: {
                modelName: result.model_name ?? 'unknown',
                inputType: result.input_type,
                sourceFilename: this.safeFilename(file.originalname),
                snapshotDate: result.snapshot_date ? new Date(`${result.snapshot_date}T00:00:00.000Z`) : null,
                rowsRead: result.rows_read,
                customersScored: result.customers_scored,
                customersSkipped: result.customers_skipped,
                skipped: (result.skipped ?? []) as unknown as Prisma.InputJsonValue,
                skippedTruncated: Boolean(result.skipped_truncated),
                warnings: (result.warnings ?? []) as unknown as Prisma.InputJsonValue,
                cleaning: result.cleaning
                  ? (result.cleaning as unknown as Prisma.InputJsonValue)
                  : undefined,
                clusterCounts: result.cluster_counts as unknown as Prisma.InputJsonValue,
              },
            });
            for (let start = 0; start < rows.length; start += SEGMENTATION_INSERT_CHUNK_SIZE) {
              await tx.customerSegment.createMany({
                data: rows
                  .slice(start, start + SEGMENTATION_INSERT_CHUNK_SIZE)
                  .map((row) => ({ ...row, runId: created.id })),
              });
            }
            return created;
          },
          { timeout: SEGMENTATION_TRANSACTION_TIMEOUT_MS, maxWait: 10_000 },
        ),
      'Failed to save the segmentation results',
    );

    return this.buildSummary(run);
  }

  // ---------------------------------------------------------------------------------------------

  private validateFile(file: UploadedCsvFile | undefined) {
    if (!file) {
      throw new BadRequestException('No file provided in form-data field "file".');
    }
    if (!file.buffer || file.size === 0 || file.buffer.length === 0) {
      throw new BadRequestException('The uploaded file is empty.');
    }
    if (file.size > SEGMENTATION_MAX_UPLOAD_BYTES || file.buffer.length > SEGMENTATION_MAX_UPLOAD_BYTES) {
      throw new PayloadTooLargeException('The file is too large. The maximum size is 100 MB.');
    }
    if (!/\.csv$/i.test(file.originalname || '')) {
      throw new BadRequestException('Only .csv files are supported. Export Excel files as CSV first.');
    }
  }

  private validateSnapshotDate(value: string) {
    const parsed = new Date(`${value}T00:00:00.000Z`);
    const valid =
      /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
    if (!valid) {
      throw new BadRequestException('snapshot_date must be a valid date in the format YYYY-MM-DD.');
    }
  }

  private safeFilename(name: string | undefined): string | null {
    // eslint-disable-next-line no-control-regex
    const cleaned = (name ?? '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 255);
    return cleaned || null;
  }

  /** Validates the AI response and maps predictions to database rows before anything is written. */
  private toCustomerRows(result: SegmentationPredictResponse) {
    const invalid = () =>
      new BadGatewayException({ message: 'Segmentation service returned an unexpected response' });

    if (
      !result ||
      typeof result.input_type !== 'string' ||
      !Array.isArray(result.predictions) ||
      !Array.isArray(result.cluster_counts) ||
      !Number.isInteger(result.rows_read) ||
      !Number.isInteger(result.customers_scored) ||
      !Number.isInteger(result.customers_skipped)
    ) {
      this.logger.error('Segmentation response is missing required fields.');
      throw invalid();
    }

    return result.predictions.map((p) => {
      const numbers = [p?.recency_days, p?.frequency, p?.monetary, p?.tenure_days];
      if (
        !Number.isInteger(p?.cluster) ||
        typeof p?.cluster_label !== 'string' ||
        numbers.some((n) => typeof n !== 'number' || !Number.isFinite(n))
      ) {
        this.logger.error('Segmentation response contains a malformed prediction.');
        throw invalid();
      }
      return {
        customerId: p.customer_id === undefined || p.customer_id === null ? null : String(p.customer_id),
        clusterNumber: p.cluster,
        clusterLabel: p.cluster_label,
        recencyDays: p.recency_days,
        frequency: p.frequency,
        monetary: p.monetary,
        tenureDays: p.tenure_days,
        country: p.country ? String(p.country) : null,
      };
    });
  }

  private async trySyncClustersFromModel() {
    try {
      const info = await this.mlClient.getModelInfo();
      if (Array.isArray(info?.clusters)) {
        await this.syncClusters(info.clusters);
      }
    } catch (err: any) {
      this.logger.warn(`Cluster definitions were not synchronized: ${err?.message ?? err}`);
    }
  }

  private async syncClusters(clusters: SegmentationClusterInfo[]) {
    const valid = clusters.filter((c) => Number.isInteger(c?.cluster) && typeof c?.label === 'string');
    if (valid.length === 0) {
      return;
    }
    try {
      await this.prisma.$transaction(
        valid.map((c) =>
          this.prisma.segmentationCluster.upsert({
            where: { clusterNumber: c.cluster },
            create: {
              clusterNumber: c.cluster,
              label: c.label,
              metadata: c as unknown as Prisma.InputJsonValue,
            },
            update: { label: c.label, metadata: c as unknown as Prisma.InputJsonValue },
          }),
        ),
      );
    } catch (err: any) {
      // The definitions were still read successfully from the model, so do not fail the request.
      this.logger.warn(`Could not store cluster definitions: ${err?.message ?? err}`);
    }
  }

  private async buildSummary(run: {
    id: string;
    modelName: string;
    inputType: string;
    sourceFilename: string | null;
    snapshotDate: Date | null;
    rowsRead: number;
    customersScored: number;
    customersSkipped: number;
    skipped: Prisma.JsonValue;
    skippedTruncated: boolean;
    warnings: Prisma.JsonValue;
    cleaning: Prisma.JsonValue | null;
    clusterCounts: Prisma.JsonValue;
    createdAt: Date;
  }): Promise<SegmentationRunSummary> {
    const groups = await this.db(
      () =>
        this.prisma.customerSegment.groupBy({
          by: ['clusterNumber', 'clusterLabel'],
          where: { runId: run.id },
          _count: { _all: true },
          _avg: { recencyDays: true, frequency: true, monetary: true, tenureDays: true },
          orderBy: { clusterNumber: 'asc' },
        }),
      'Failed to compute segment statistics',
    );

    const total = groups.reduce((sum, g) => sum + g._count._all, 0);
    const round = (value: number | null) => (value === null || value === undefined ? null : Math.round(value * 100) / 100);
    const clusterStatistics: SegmentationClusterStatistics[] = groups.map((g) => ({
      cluster: g.clusterNumber,
      label: g.clusterLabel,
      customers: g._count._all,
      percentage: total ? Math.round((10000 * g._count._all) / total) / 100 : 0,
      avgRecencyDays: round(g._avg.recencyDays),
      avgFrequency: round(g._avg.frequency),
      avgMonetary: round(g._avg.monetary),
      avgTenureDays: round(g._avg.tenureDays),
    }));

    return {
      run: {
        id: run.id,
        modelName: run.modelName,
        inputType: run.inputType,
        sourceFilename: run.sourceFilename,
        snapshotDate: this.formatDate(run.snapshotDate),
        createdAt: run.createdAt,
      },
      counts: {
        rowsRead: run.rowsRead,
        customersScored: run.customersScored,
        customersSkipped: run.customersSkipped,
        skippedTruncated: run.skippedTruncated,
      },
      clusterCounts: run.clusterCounts as unknown as SegmentationClusterCount[],
      clusterStatistics,
      warnings: (run.warnings ?? []) as unknown as string[],
      cleaning: (run.cleaning ?? null) as unknown as Record<string, number> | null,
      skipped: (run.skipped ?? []) as unknown as SegmentationSkippedRow[],
    };
  }

  private paginationMeta(page: number, limit: number, total: number) {
    return { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) };
  }

  private formatDate(value: Date | null): string | null {
    return value ? value.toISOString().slice(0, 10) : null;
  }

  /** Runs a database operation; real errors are logged, and only a generic message reaches the client. */
  private async db<T>(operation: () => Promise<T>, message: string): Promise<T> {
    try {
      return await operation();
    } catch (err: any) {
      if (err instanceof HttpException) {
        throw err;
      }
      this.logger.error(`${message}: ${err?.message ?? err}`, err?.stack);
      throw new InternalServerErrorException(message);
    }
  }
}
