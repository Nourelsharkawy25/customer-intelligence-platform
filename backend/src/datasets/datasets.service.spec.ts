import { Test, TestingModule } from '@nestjs/testing';
import { DatasetsService, FOUNDATIONAL_DATASETS } from './datasets.service';
import { PrismaService } from '../prisma/prisma.service';
import { ChurnService } from '../churn/churn.service';
import { NotFoundException, BadRequestException } from '@nestjs/common';

describe('DatasetsService', () => {
  let service: DatasetsService;
  let mockPrisma: {
    dataset: {
      upsert: jest.Mock;
      findMany: jest.Mock;
      findFirst: jest.Mock;
      create: jest.Mock;
      deleteMany: jest.Mock;
    };
  };
  let mockChurnService: {
    predictBatch: jest.Mock;
  };

  const sampleDbRecord = {
    id: 'mock-uuid-ibm',
    key: 'ibm-telco-churn',
    name: 'IBM Telco Customer Churn',
    pipeline: 'churn-prediction',
    purpose: 'Supervised churn prediction benchmark using telco customer behavioral and demographic features',
    sourceUrl: 'https://www.ibm.com/support/pages/ibm-telco-customer-churn-data',
    license: 'CC BY 4.0',
    format: 'CSV',
    status: 'REGISTERED',
    description: 'IBM Telco Customer Churn dataset with 7,043 records and 20 features for churn prediction modeling.',
    rowCount: null,
    columnCount: null,
    missingValues: null,
    duplicateRows: null,
    schemaCompatible: null,
    filePath: null,
    createdAt: new Date('2026-10-20T00:00:00.000Z'),
    updatedAt: new Date('2026-10-20T00:00:00.000Z'),
  };

  beforeEach(async () => {
    mockPrisma = {
      dataset: {
        upsert: jest.fn(),
        findMany: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        deleteMany: jest.fn(),
      },
    };

    mockChurnService = {
      predictBatch: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DatasetsService,
        {
          provide: PrismaService,
          useValue: mockPrisma,
        },
        {
          provide: ChurnService,
          useValue: mockChurnService,
        },
      ],
    }).compile();

    service = module.get<DatasetsService>(DatasetsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('seedFoundationalDatasets', () => {
    it('should upsert both IBM Telco Churn and UCI Retail datasets', async () => {
      mockPrisma.dataset.upsert.mockResolvedValue({});
      mockPrisma.dataset.deleteMany.mockResolvedValue({ count: 1 });

      await service.seedFoundationalDatasets();

      expect(mockPrisma.dataset.deleteMany).toHaveBeenCalledWith({});
      expect(mockPrisma.dataset.create).toHaveBeenCalledTimes(FOUNDATIONAL_DATASETS.length);
      expect(mockPrisma.dataset.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            key: 'ibm-telco-churn',
            status: 'REGISTERED',
          }),
        }),
      );
      expect(mockPrisma.dataset.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            key: 'uci-online-retail',
            status: 'REGISTERED',
          }),
        }),
      );
    });
  });

  describe('findAll', () => {
    it('should return mapped dataset metadata array', async () => {
      mockPrisma.dataset.findMany.mockResolvedValue([sampleDbRecord]);

      const result = await service.findAll();

      expect(result).toHaveLength(1);
      expect(result[0].key).toBe('ibm-telco-churn');
      expect(result[0].status).toBe('REGISTERED');
      expect(result[0].rowCount).toBeUndefined();
    });
  });

  describe('findByKeyOrId', () => {
    it('should return dataset metadata when found by key or id', async () => {
      mockPrisma.dataset.findFirst.mockResolvedValue(sampleDbRecord);

      const result = await service.findByKeyOrId('ibm-telco-churn');
      expect(result.key).toBe('ibm-telco-churn');
      expect(result.name).toBe('IBM Telco Customer Churn');
      expect(result.pipeline).toBe('churn-prediction');
    });

    it('should throw NotFoundException when dataset is not found', async () => {
      mockPrisma.dataset.findFirst.mockResolvedValue(null);

      await expect(service.findByKeyOrId('non-existent')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('uploadAndProfileCsv', () => {
    it('should profile and persist valid CSV dataset with quality report and preview rows', async () => {
      const csvContent =
        'Age,Gender,Tenure,Usage Frequency,Support Calls,Payment Delay,Subscription Type,Contract Length,Total Spend,Last Interaction\n' +
        '45,Female,12,15,4,8,Basic,Monthly,450,22\n' +
        '32,Male,36,28,1,0,Premium,Annual,1800,5\n';

      const file = {
        originalname: 'customers.csv',
        buffer: Buffer.from(csvContent, 'utf-8'),
        mimetype: 'text/csv',
      };

      mockPrisma.dataset.create.mockResolvedValue({
        ...sampleDbRecord,
        id: 'new-upload-uuid',
        key: 'upload-test-key',
        name: 'customers.csv',
        rowCount: 2,
        columnCount: 10,
        schemaCompatible: true,
      });

      const res = await service.uploadAndProfileCsv(file);

      expect(res.dataQualityReport.rowCount).toBe(2);
      expect(res.dataQualityReport.columnCount).toBe(10);
      expect(res.dataQualityReport.schemaCompatible).toBe(true);
      expect(res.dataQualityReport.missingColumns).toEqual([]);
      expect(res.previewRows).toHaveLength(2);
      expect(res.previewRows[0]['Age']).toBe('45');
      expect(mockPrisma.dataset.create).toHaveBeenCalled();
    });

    it('should reject non-CSV files with 400 Bad Request', async () => {
      const file = {
        originalname: 'customer_report.pdf',
        buffer: Buffer.from('%PDF-1.4 ...', 'utf-8'),
        mimetype: 'application/pdf',
      };

      await expect(service.uploadAndProfileCsv(file)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should reject empty or missing file with 400 Bad Request', async () => {
      await expect(
        service.uploadAndProfileCsv({ originalname: '', buffer: null as any }),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
