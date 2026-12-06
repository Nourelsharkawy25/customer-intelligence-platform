import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  OnModuleInit,
} from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { PrismaService } from '../prisma/prisma.service';
import { ChurnService } from '../churn/churn.service';
import {
  DatasetMetadataDto,
  DataQualityReportDto,
  UploadDatasetResponseDto,
} from './dto/dataset-response.dto';
import { CustomerRecordDto } from '../churn/dto/churn-prediction.dto';
import { BatchPredictionResponse } from '../ml-client/ml-client.service';

export const KAGGLE_CHURN_BASE_COLUMNS = [
  'Age',
  'Gender',
  'Tenure',
  'Usage Frequency',
  'Support Calls',
  'Payment Delay',
  'Subscription Type',
  'Contract Length',
  'Total Spend',
  'Last Interaction',
];

export const FOUNDATIONAL_DATASETS: Omit<DatasetMetadataDto, 'id' | 'createdAt' | 'updatedAt'>[] = [
  {
    key: 'ibm-telco-churn',
    name: 'IBM Telco Customer Churn',
    pipeline: 'churn-prediction',
    purpose: 'Supervised churn prediction benchmark using telco customer behavioral and demographic features',
    sourceUrl: 'https://www.ibm.com/support/pages/ibm-telco-customer-churn-data',
    license: 'CC BY 4.0',
    format: 'CSV',
    status: 'REGISTERED',
    description: 'IBM Telco Customer Churn dataset with 7,043 records and 20 features for churn prediction modeling.',
  },
  {
    key: 'uci-online-retail',
    name: 'UCI Online Retail',
    pipeline: 'retail-segmentation',
    purpose: 'Transactional history for RFM customer segmentation and behavioral clustering',
    sourceUrl: 'https://archive.ics.uci.edu/dataset/352/online+retail',
    license: 'Creative Commons Attribution 4.0 International (CC BY 4.0)',
    format: 'XLSX / CSV',
    status: 'REGISTERED',
    description: 'UK online retail transactions between Dec 2010 and Dec 2011.',
  },
];

export interface UploadedFilePayload {
  originalname: string;
  buffer: Buffer;
  mimetype?: string;
  size?: number;
}

@Injectable()
export class DatasetsService implements OnModuleInit {
  private readonly logger = new Logger(DatasetsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly churnService: ChurnService,
  ) {}

  async onModuleInit() {
    await this.seedFoundationalDatasets();
  }

  /**
   * Ensures foundational dataset metadata records are registered in PostgreSQL.
   */
  async seedFoundationalDatasets(): Promise<void> {
    try {
      // Remove all datasets to ensure clean seed state
      await this.prisma.dataset.deleteMany({});

      for (const ds of FOUNDATIONAL_DATASETS) {
        await this.prisma.dataset.create({
          data: {
            key: ds.key,
            name: ds.name,
            pipeline: ds.pipeline,
            purpose: ds.purpose,
            sourceUrl: ds.sourceUrl,
            license: ds.license,
            format: ds.format,
            status: ds.status,
            description: ds.description,
            rowCount: null,
            columnCount: null,
            missingValues: null,
            duplicateRows: null,
            schemaCompatible: null,
          },
        });
      }
      this.logger.log('Foundational dataset metadata registered in PostgreSQL.');
    } catch (err) {
      this.logger.warn(`Could not seed foundational datasets: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  /**
   * Retrieves all registered datasets from PostgreSQL.
   */
  async findAll(): Promise<DatasetMetadataDto[]> {
    const records = await this.prisma.dataset.findMany({
      orderBy: { createdAt: 'asc' },
    });

    return records.map((r) => this.mapToDto(r));
  }

  /**
   * Retrieves a single dataset metadata record by key or UUID.
   */
  async findByKeyOrId(keyOrId: string): Promise<DatasetMetadataDto> {
    const record = await this.prisma.dataset.findFirst({
      where: {
        OR: [{ id: keyOrId }, { key: keyOrId }],
      },
    });

    if (!record) {
      throw new NotFoundException(`Dataset not found for key or ID: ${keyOrId}`);
    }

    return this.mapToDto(record);
  }

  /**
   * Uploads and profiles a real CSV dataset, computing a Data Quality Report.
   */
  async uploadAndProfileCsv(file: UploadedFilePayload): Promise<UploadDatasetResponseDto> {
    if (!file || !file.buffer || !file.originalname) {
      throw new BadRequestException('No file provided for upload.');
    }

    if (!file.originalname.toLowerCase().endsWith('.csv')) {
      throw new BadRequestException('Only .csv files are supported. Please upload a valid CSV file.');
    }

    const storageRoot = process.env.STORAGE_PATH || path.join(process.cwd(), 'storage');
    const uploadsDir = path.resolve(storageRoot, 'uploads');
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }

    const sanitizedBase = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    const safeFilename = `${Date.now()}-${sanitizedBase}`;
    const filePath = path.join(uploadsDir, safeFilename);

    fs.writeFileSync(filePath, file.buffer);

    const content = file.buffer.toString('utf-8');
    const lines = content.split(/\r?\n/).filter((line) => line.trim().length > 0);

    if (lines.length < 2) {
      throw new BadRequestException('CSV file must contain a header and at least one data row.');
    }

    const headerLine = lines[0];
    const commaCount = (headerLine.match(/,/g) || []).length;
    const semicolonCount = (headerLine.match(/;/g) || []).length;
    const delimiter = semicolonCount > commaCount ? ';' : ',';

    const columns = headerLine
      .split(delimiter)
      .map((col) => col.replace(/^["']|["']$/g, '').trim());

    const lowerColumns = columns.map((c) => c.toLowerCase());
    const missingColumns = KAGGLE_CHURN_BASE_COLUMNS.filter(
      (req) => !lowerColumns.includes(req.toLowerCase()),
    );
    const schemaCompatible = missingColumns.length === 0;

    let missingValuesCount = 0;
    let duplicateRowCount = 0;
    const seenRows = new Set<string>();
    const previewRows: Record<string, any>[] = [];

    const dataLines = lines.slice(1);
    for (let i = 0; i < dataLines.length; i++) {
      const line = dataLines[i];
      if (seenRows.has(line)) {
        duplicateRowCount++;
      } else {
        seenRows.add(line);
      }

      const values = line.split(delimiter).map((val) => val.replace(/^["']|["']$/g, '').trim());

      const rowObj: Record<string, any> = {};
      for (let c = 0; c < columns.length; c++) {
        const colName = columns[c];
        const val = values[c] ?? '';
        if (
          val === '' ||
          val.toLowerCase() === 'null' ||
          val.toLowerCase() === 'nan' ||
          val.toLowerCase() === 'none'
        ) {
          missingValuesCount++;
        }
        rowObj[colName] = val;
      }

      if (i < 10) {
        previewRows.push(rowObj);
      }
    }

    const rowCount = dataLines.length;
    const columnCount = columns.length;

    const dataQualityReport: DataQualityReportDto = {
      rowCount,
      columnCount,
      columns,
      missingValuesCount,
      duplicateRowCount,
      schemaCompatible,
      requiredColumns: KAGGLE_CHURN_BASE_COLUMNS,
      missingColumns,
    };

    const datasetKey = `upload-${Date.now()}`;
    const savedRecord = await this.prisma.dataset.create({
      data: {
        key: datasetKey,
        name: file.originalname,
        pipeline: schemaCompatible ? 'churn-prediction' : 'unassigned',
        purpose: 'User uploaded dataset for batch scoring and data quality profiling',
        format: 'CSV',
        status: 'PROFILED',
        description: `Uploaded CSV dataset with ${rowCount} rows and ${columnCount} columns.`,
        filePath,
        rowCount,
        columnCount,
        missingValues: missingValuesCount,
        duplicateRows: duplicateRowCount,
        schemaCompatible,
      },
    });

    return {
      dataset: this.mapToDto(savedRecord),
      dataQualityReport,
      previewRows,
    };
  }

  /**
   * Executes batch churn prediction on an uploaded CSV dataset.
   */
  async predictDatasetChurn(keyOrId: string): Promise<BatchPredictionResponse> {
    const dataset = await this.findByKeyOrId(keyOrId);

    if (!dataset.filePath || !fs.existsSync(dataset.filePath)) {
      throw new BadRequestException(
        `Dataset file not found on disk at: ${dataset.filePath ?? 'undefined'}`,
      );
    }

    if (!dataset.schemaCompatible) {
      throw new BadRequestException(
        'Dataset schema is incompatible with the 10-feature Churn Prediction model. Missing required columns.',
      );
    }

    const content = fs.readFileSync(dataset.filePath, 'utf-8');
    const lines = content.split(/\r?\n/).filter((l) => l.trim().length > 0);

    if (lines.length < 2) {
      throw new BadRequestException('Dataset has no data rows to score.');
    }

    const headerLine = lines[0];
    const delimiter = (headerLine.match(/;/g) || []).length > (headerLine.match(/,/g) || []).length ? ';' : ',';
    const headers = headerLine.split(delimiter).map((h) => h.replace(/^["']|["']$/g, '').trim());

    const getColIndex = (target: string): number => {
      const targetLower = target.toLowerCase();
      return headers.findIndex((h) => h.toLowerCase() === targetLower);
    };

    const ageIdx = getColIndex('Age');
    const genderIdx = getColIndex('Gender');
    const tenureIdx = getColIndex('Tenure');
    const usageIdx = getColIndex('Usage Frequency');
    const supportIdx = getColIndex('Support Calls');
    const paymentIdx = getColIndex('Payment Delay');
    const subscriptionIdx = getColIndex('Subscription Type');
    const contractIdx = getColIndex('Contract Length');
    const totalSpendIdx = getColIndex('Total Spend');
    const lastInteractionIdx = getColIndex('Last Interaction');
    const spendPerTenureIdx = getColIndex('Spend_Per_Tenure');
    const supportCallsPerUsageIdx = getColIndex('Support_Calls_Per_Usage');

    const parseNum = (idx: number, fallback: number): number => {
      if (idx < 0) return fallback;
      const raw = valsRef[idx];
      if (raw === undefined || raw === '') return fallback;
      const num = Number(raw);
      return Number.isFinite(num) ? num : fallback;
    };
    const parseStr = (idx: number, fallback: string): string => {
      if (idx < 0) return fallback;
      const raw = valsRef[idx];
      return raw && raw.length > 0 ? raw : fallback;
    };

    const records: CustomerRecordDto[] = [];
    const dataLines = lines.slice(1);
    let valsRef: string[] = [];

    for (const line of dataLines) {
      valsRef = line.split(delimiter).map((v) => v.replace(/^["']|["']$/g, '').trim());

      const age = parseNum(ageIdx, 30);
      const gender = parseStr(genderIdx, 'Female');
      const tenure = parseNum(tenureIdx, 1);
      const usage = parseNum(usageIdx, 1);
      const support = parseNum(supportIdx, 0);
      const paymentDelay = parseNum(paymentIdx, 0);
      const subscriptionType = parseStr(subscriptionIdx, 'Standard');
      const contractLength = parseStr(contractIdx, 'Monthly');
      const totalSpend = parseNum(totalSpendIdx, 0);
      const lastInteraction = parseNum(lastInteractionIdx, 0);

      const spendPerTenure =
        spendPerTenureIdx >= 0 && valsRef[spendPerTenureIdx] !== undefined && valsRef[spendPerTenureIdx] !== ''
          ? parseNum(spendPerTenureIdx, totalSpend / (tenure > 0 ? tenure : 1))
          : totalSpend / (tenure > 0 ? tenure : 1);

      const supportCallsPerUsage =
        supportCallsPerUsageIdx >= 0 &&
        valsRef[supportCallsPerUsageIdx] !== undefined &&
        valsRef[supportCallsPerUsageIdx] !== ''
          ? parseNum(supportCallsPerUsageIdx, support / (usage > 0 ? usage : 1))
          : support / (usage > 0 ? usage : 1);

      records.push({
        Age: age,
        Gender: gender,
        Tenure: tenure,
        'Usage Frequency': usage,
        'Support Calls': support,
        'Payment Delay': paymentDelay,
        'Subscription Type': subscriptionType,
        'Contract Length': contractLength,
        'Total Spend': totalSpend,
        'Last Interaction': lastInteraction,
        Spend_Per_Tenure: spendPerTenure,
        Support_Calls_Per_Usage: supportCallsPerUsage,
      });
    }

    return this.churnService.predictBatch({ records });
  }

  private mapToDto(record: any): DatasetMetadataDto {
    return {
      id: record.id,
      key: record.key,
      name: record.name,
      pipeline: record.pipeline,
      purpose: record.purpose,
      sourceUrl: record.sourceUrl,
      license: record.license,
      format: record.format,
      status: record.status,
      description: record.description,
      filePath: record.filePath,
      rowCount: record.rowCount ?? undefined,
      columnCount: record.columnCount ?? undefined,
      missingValues: record.missingValues ?? undefined,
      duplicateRows: record.duplicateRows ?? undefined,
      schemaCompatible: record.schemaCompatible ?? undefined,
      createdAt: record.createdAt.toISOString(),
      updatedAt: record.updatedAt.toISOString(),
    };
  }
}
