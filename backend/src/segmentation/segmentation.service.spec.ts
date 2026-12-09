import {
  BadGatewayException,
  BadRequestException,
  InternalServerErrorException,
  NotFoundException,
  PayloadTooLargeException,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { SegmentationService, UploadedCsvFile } from './segmentation.service';
import { SegmentationMlClientService } from './segmentation-ml-client.service';
import { PrismaService } from '../prisma/prisma.service';
import { SEGMENTATION_INSERT_CHUNK_SIZE } from './segmentation.constants';

const CLUSTERS = [
  { cluster: 0, label: 'Lapsed one-time buyers', customers: 1811 },
  { cluster: 1, label: 'Loyal high-value', customers: 1088 },
  { cluster: 2, label: 'New recent customers', customers: 415 },
];

function csvFile(overrides: Partial<UploadedCsvFile> = {}): UploadedCsvFile {
  const buffer = Buffer.from('CustomerID,RecencyDays,Frequency,Monetary,CustomerTenureDays\n1,2,3,4,5\n');
  return { originalname: 'customers.csv', mimetype: 'text/csv', size: buffer.length, buffer, ...overrides };
}

function prediction(index: number, extra: Record<string, unknown> = {}) {
  return {
    customer_id: String(1000 + index),
    cluster: index % 3,
    cluster_label: CLUSTERS[index % 3].label,
    recency_days: 10 + index,
    frequency: 2,
    monetary: 100.5,
    tenure_days: 50,
    ...extra,
  };
}

function aiResult(predictions: any[], overrides: Record<string, unknown> = {}) {
  return {
    model_name: 'KMeans',
    input_type: 'customer_features',
    snapshot_date: null,
    rows_read: predictions.length + 1,
    customers_scored: predictions.length,
    customers_skipped: 1,
    skipped: [{ row: 3, customer_id: 'bad', reason: 'Monetary must be >= 0' }],
    skipped_truncated: false,
    warnings: ['1 customer(s) had CustomerTenureDays below 1; set to 1, as in the training notebook.'],
    cleaning: null,
    cluster_counts: CLUSTERS.map((c) => ({ cluster: c.cluster, label: c.label, customers: 1, percentage: 33.33 })),
    predictions,
    ...overrides,
  };
}

describe('SegmentationService', () => {
  let service: SegmentationService;
  let tx: { segmentationRun: { create: jest.Mock }; customerSegment: { createMany: jest.Mock } };
  let prisma: any;
  let ml: { getModelInfo: jest.Mock; predictCsv: jest.Mock };

  const savedRun = {
    id: 'run-1',
    modelName: 'KMeans',
    inputType: 'customer_features',
    sourceFilename: 'customers.csv',
    snapshotDate: null,
    rowsRead: 4,
    customersScored: 3,
    customersSkipped: 1,
    skipped: [{ row: 3, customer_id: 'bad', reason: 'Monetary must be >= 0' }],
    skippedTruncated: false,
    warnings: ['w'],
    cleaning: null,
    clusterCounts: [],
    createdAt: new Date('2026-12-07T10:00:00Z'),
  };

  beforeEach(() => {
    tx = {
      segmentationRun: { create: jest.fn().mockResolvedValue(savedRun) },
      customerSegment: { createMany: jest.fn().mockResolvedValue({ count: 0 }) },
    };
    prisma = {
      segmentationRun: { findMany: jest.fn(), findUnique: jest.fn(), count: jest.fn() },
      segmentationCluster: { findMany: jest.fn().mockResolvedValue([]), upsert: jest.fn((args) => args) },
      customerSegment: {
        findMany: jest.fn(),
        count: jest.fn(),
        groupBy: jest.fn().mockResolvedValue([]),
      },
      $transaction: jest.fn(async (arg: any) => (typeof arg === 'function' ? arg(tx) : Promise.all(arg))),
    };
    ml = {
      getModelInfo: jest.fn().mockResolvedValue({ model_name: 'KMeans', clusters: CLUSTERS }),
      predictCsv: jest.fn(),
    };
    service = new SegmentationService(prisma as PrismaService, ml as unknown as SegmentationMlClientService);
    jest.spyOn((service as any).logger, 'warn').mockImplementation(() => undefined);
    jest.spyOn((service as any).logger, 'error').mockImplementation(() => undefined);
  });

  describe('predictFromUpload', () => {
    it('forwards the CSV to the AI service and saves the run and every prediction in one transaction', async () => {
      ml.predictCsv.mockResolvedValue(aiResult([prediction(0), prediction(1), prediction(2, { country: 'France' })]));
      const file = csvFile();

      const summary = await service.predictFromUpload(file, undefined);

      expect(ml.predictCsv).toHaveBeenCalledWith(file.buffer, undefined);
      expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), expect.objectContaining({ timeout: expect.any(Number) }));
      expect(tx.segmentationRun.create).toHaveBeenCalledTimes(1);
      const data = tx.segmentationRun.create.mock.calls[0][0].data;
      expect(data).toMatchObject({
        modelName: 'KMeans',
        inputType: 'customer_features',
        sourceFilename: 'customers.csv',
        snapshotDate: null,
        rowsRead: 4,
        customersScored: 3,
        customersSkipped: 1,
        skippedTruncated: false,
      });
      expect(data.cleaning).toBeUndefined();
      expect(tx.customerSegment.createMany).toHaveBeenCalledTimes(1);
      const rows = tx.customerSegment.createMany.mock.calls[0][0].data;
      expect(rows).toHaveLength(3);
      expect(rows[0]).toEqual({
        runId: 'run-1',
        customerId: '1000',
        clusterNumber: 0,
        clusterLabel: 'Lapsed one-time buyers',
        recencyDays: 10,
        frequency: 2,
        monetary: 100.5,
        tenureDays: 50,
        country: null,
      });
      expect(rows[2].country).toBe('France');
      expect(summary.run.id).toBe('run-1');
      expect(summary.counts).toEqual({ rowsRead: 4, customersScored: 3, customersSkipped: 1, skippedTruncated: false });
      expect(summary.warnings).toEqual(['w']);
    });

    it('passes the snapshot date to the AI service and stores it as a date', async () => {
      ml.predictCsv.mockResolvedValue(
        aiResult([prediction(0)], { input_type: 'transactions', snapshot_date: '2011-09-01', cleaning: { rows_read: 10 } }),
      );

      await service.predictFromUpload(csvFile(), '2011-09-01');

      expect(ml.predictCsv).toHaveBeenCalledWith(expect.any(Buffer), '2011-09-01');
      const data = tx.segmentationRun.create.mock.calls[0][0].data;
      expect(data.snapshotDate).toEqual(new Date('2011-09-01T00:00:00.000Z'));
      expect(data.cleaning).toEqual({ rows_read: 10 });
    });

    it('inserts large result sets in chunks', async () => {
      const total = SEGMENTATION_INSERT_CHUNK_SIZE * 2 + 5;
      ml.predictCsv.mockResolvedValue(aiResult(Array.from({ length: total }, (_, i) => prediction(i))));

      await service.predictFromUpload(csvFile());

      const sizes = tx.customerSegment.createMany.mock.calls.map((call) => call[0].data.length);
      expect(sizes).toEqual([SEGMENTATION_INSERT_CHUNK_SIZE, SEGMENTATION_INSERT_CHUNK_SIZE, 5]);
    });

    it('saves nothing when the AI prediction fails', async () => {
      ml.predictCsv.mockRejectedValue(new UnprocessableEntityException({ message: 'bad file', error: [] }));

      await expect(service.predictFromUpload(csvFile())).rejects.toBeInstanceOf(UnprocessableEntityException);
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(tx.segmentationRun.create).not.toHaveBeenCalled();
    });

    it('propagates an unavailable AI service without saving', async () => {
      ml.predictCsv.mockRejectedValue(new ServiceUnavailableException({ message: 'Segmentation service is unreachable' }));
      await expect(service.predictFromUpload(csvFile())).rejects.toBeInstanceOf(ServiceUnavailableException);
      expect(tx.segmentationRun.create).not.toHaveBeenCalled();
    });

    it('rejects a malformed AI response before writing anything', async () => {
      ml.predictCsv.mockResolvedValue({ model_name: 'KMeans' });
      await expect(service.predictFromUpload(csvFile())).rejects.toBeInstanceOf(BadGatewayException);

      ml.predictCsv.mockResolvedValue(aiResult([prediction(0, { monetary: 'oops' })]));
      await expect(service.predictFromUpload(csvFile())).rejects.toBeInstanceOf(BadGatewayException);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('still saves the run when cluster definitions cannot be synchronized', async () => {
      ml.predictCsv.mockResolvedValue(aiResult([prediction(0)]));
      ml.getModelInfo.mockRejectedValue(new ServiceUnavailableException('down'));

      const summary = await service.predictFromUpload(csvFile());
      expect(summary.run.id).toBe('run-1');
      expect(tx.customerSegment.createMany).toHaveBeenCalled();
    });

    it('hides database errors behind a generic message', async () => {
      ml.predictCsv.mockResolvedValue(aiResult([prediction(0)]));
      prisma.$transaction.mockRejectedValue(new Error('connection to "db:5432" refused'));

      const error: any = await service.predictFromUpload(csvFile()).catch((e) => e);
      expect(error).toBeInstanceOf(InternalServerErrorException);
      expect(error.message).toBe('Failed to save the segmentation results');
    });

    it('validates the file before calling the AI service', async () => {
      await expect(service.predictFromUpload(undefined as any)).rejects.toBeInstanceOf(BadRequestException);
      await expect(service.predictFromUpload(csvFile({ size: 0, buffer: Buffer.alloc(0) }))).rejects.toThrow('empty');
      await expect(service.predictFromUpload(csvFile({ originalname: 'data.xlsx' }))).rejects.toThrow('.csv');
      await expect(service.predictFromUpload(csvFile({ size: 101 * 1024 * 1024 }))).rejects.toBeInstanceOf(
        PayloadTooLargeException,
      );
      await expect(service.predictFromUpload(csvFile(), '2011-13-45')).rejects.toBeInstanceOf(BadRequestException);
      await expect(service.predictFromUpload(csvFile(), '01/09/2011')).rejects.toBeInstanceOf(BadRequestException);
      expect(ml.predictCsv).not.toHaveBeenCalled();
    });
  });

  describe('getClusters', () => {
    it('returns the model clusters and upserts them by cluster number', async () => {
      const result = await service.getClusters();

      expect(result).toEqual({ source: 'model', clusters: CLUSTERS });
      expect(prisma.segmentationCluster.upsert).toHaveBeenCalledTimes(3);
      expect(prisma.segmentationCluster.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { clusterNumber: 1 },
          create: { clusterNumber: 1, label: 'Loyal high-value', metadata: CLUSTERS[1] },
          update: { label: 'Loyal high-value', metadata: CLUSTERS[1] },
        }),
      );
    });

    it('falls back to the stored definitions when the AI service is unavailable', async () => {
      ml.getModelInfo.mockRejectedValue(new ServiceUnavailableException('down'));
      prisma.segmentationCluster.findMany.mockResolvedValue(CLUSTERS.map((c) => ({ clusterNumber: c.cluster, metadata: c })));

      await expect(service.getClusters()).resolves.toEqual({ source: 'database', clusters: CLUSTERS });
    });

    it('fails when the AI service is down and nothing is stored', async () => {
      ml.getModelInfo.mockRejectedValue(new ServiceUnavailableException('down'));
      await expect(service.getClusters()).rejects.toBeInstanceOf(ServiceUnavailableException);
    });

    it('does not fail when storing the definitions fails', async () => {
      prisma.$transaction.mockRejectedValue(new Error('db down'));
      await expect(service.getClusters()).resolves.toEqual({ source: 'model', clusters: CLUSTERS });
    });

    it('rejects a model-info response without clusters', async () => {
      ml.getModelInfo.mockResolvedValue({ model_name: 'KMeans' });
      await expect(service.getClusters()).rejects.toBeInstanceOf(BadGatewayException);
    });
  });

  describe('listRuns', () => {
    it('returns newest runs first with pagination metadata', async () => {
      prisma.segmentationRun.findMany.mockResolvedValue([{ ...savedRun, snapshotDate: new Date('2011-09-01T00:00:00Z') }]);
      prisma.segmentationRun.count.mockResolvedValue(45);

      const result = await service.listRuns({ page: 3, limit: 20 });

      expect(prisma.segmentationRun.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ orderBy: { createdAt: 'desc' }, skip: 40, take: 20 }),
      );
      expect(result.meta).toEqual({ page: 3, limit: 20, total: 45, totalPages: 3 });
      expect(result.data[0].snapshotDate).toBe('2011-09-01');
    });

    it('uses sensible defaults', async () => {
      prisma.segmentationRun.findMany.mockResolvedValue([]);
      prisma.segmentationRun.count.mockResolvedValue(0);
      const result = await service.listRuns({});
      expect(result.meta).toEqual({ page: 1, limit: 20, total: 0, totalPages: 1 });
    });
  });

  describe('getRunSummary', () => {
    it('returns metadata, counts, warnings, cleaning and per-cluster statistics', async () => {
      prisma.segmentationRun.findUnique.mockResolvedValue({
        ...savedRun,
        cleaning: { rows_read: 10 },
        clusterCounts: [{ cluster: 0, label: 'A', customers: 3, percentage: 75 }],
      });
      prisma.customerSegment.groupBy.mockResolvedValue([
        {
          clusterNumber: 0,
          clusterLabel: 'A',
          _count: { _all: 3 },
          _avg: { recencyDays: 10.456, frequency: 2, monetary: 100.5, tenureDays: 50 },
        },
        {
          clusterNumber: 1,
          clusterLabel: 'B',
          _count: { _all: 1 },
          _avg: { recencyDays: 5, frequency: 7, monetary: 2000, tenureDays: 300 },
        },
      ]);

      const summary = await service.getRunSummary('run-1');

      expect(prisma.segmentationRun.findUnique).toHaveBeenCalledWith({ where: { id: 'run-1' } });
      expect(summary.cleaning).toEqual({ rows_read: 10 });
      expect(summary.clusterCounts).toHaveLength(1);
      expect(summary.skipped[0].reason).toContain('Monetary');
      expect(summary.clusterStatistics).toEqual([
        { cluster: 0, label: 'A', customers: 3, percentage: 75, avgRecencyDays: 10.46, avgFrequency: 2, avgMonetary: 100.5, avgTenureDays: 50 },
        { cluster: 1, label: 'B', customers: 1, percentage: 25, avgRecencyDays: 5, avgFrequency: 7, avgMonetary: 2000, avgTenureDays: 300 },
      ]);
    });

    it('returns 404 for an unknown run', async () => {
      prisma.segmentationRun.findUnique.mockResolvedValue(null);
      await expect(service.getRunSummary('missing')).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('listCustomers', () => {
    const row = {
      id: 'c1',
      runId: 'run-1',
      customerId: '12346',
      clusterNumber: 1,
      clusterLabel: 'Loyal high-value',
      recencyDays: 1,
      frequency: 2,
      monetary: 3,
      tenureDays: 4,
      country: null,
    };

    it('filters by run, cluster and a case-insensitive customer id search, with pagination', async () => {
      prisma.segmentationRun.findUnique.mockResolvedValue({ id: 'run-1' });
      prisma.customerSegment.findMany.mockResolvedValue([row]);
      prisma.customerSegment.count.mockResolvedValue(101);

      const result = await service.listCustomers('run-1', { page: 2, limit: 50, cluster: 1, search: '123' });

      const args = prisma.customerSegment.findMany.mock.calls[0][0];
      expect(args.where).toEqual({
        runId: 'run-1',
        clusterNumber: 1,
        customerId: { contains: '123', mode: 'insensitive' },
      });
      expect(args.skip).toBe(50);
      expect(args.take).toBe(50);
      expect(prisma.customerSegment.count).toHaveBeenCalledWith({ where: args.where });
      expect(result.meta).toEqual({ page: 2, limit: 50, total: 101, totalPages: 3 });
      expect(result.data[0]).toEqual({
        id: 'c1',
        customerId: '12346',
        clusterNumber: 1,
        clusterLabel: 'Loyal high-value',
        recencyDays: 1,
        frequency: 2,
        monetary: 3,
        tenureDays: 4,
        country: null,
      });
    });

    it('treats cluster 0 as a real filter and omits filters that are not given', async () => {
      prisma.segmentationRun.findUnique.mockResolvedValue({ id: 'run-1' });
      prisma.customerSegment.findMany.mockResolvedValue([]);
      prisma.customerSegment.count.mockResolvedValue(0);

      await service.listCustomers('run-1', { cluster: 0 });
      expect(prisma.customerSegment.findMany.mock.calls[0][0].where).toEqual({ runId: 'run-1', clusterNumber: 0 });

      await service.listCustomers('run-1', {});
      expect(prisma.customerSegment.findMany.mock.calls[1][0].where).toEqual({ runId: 'run-1' });
    });

    it('returns 404 for an unknown run', async () => {
      prisma.segmentationRun.findUnique.mockResolvedValue(null);
      await expect(service.listCustomers('missing', {})).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.customerSegment.findMany).not.toHaveBeenCalled();
    });
  });
});
