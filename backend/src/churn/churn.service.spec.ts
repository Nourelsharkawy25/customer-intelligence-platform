import { Test, TestingModule } from '@nestjs/testing';
import { ChurnService } from './churn.service';
import { MlClientService } from '../ml-client/ml-client.service';
import { PrismaService } from '../prisma/prisma.service';
import { CustomerRecordDto, BatchPredictDto } from './dto/churn-prediction.dto';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { ServiceUnavailableException } from '@nestjs/common';

describe('ChurnService', () => {
  let service: ChurnService;
  let mockMlClient: {
    predictSingle: jest.Mock;
    predictBatch: jest.Mock;
    explainPrediction: jest.Mock;
  };
  let mockPrisma: {
    predictionRun: {
      create: jest.Mock;
      findMany: jest.Mock;
    };
  };

  const sampleValidDto: CustomerRecordDto = {
    Age: 42,
    Gender: 'Female',
    Tenure: 24,
    'Usage Frequency': 12,
    'Support Calls': 3,
    'Payment Delay': 5,
    'Subscription Type': 'Standard',
    'Contract Length': 'Annual',
    'Total Spend': 1800.5,
    'Last Interaction': 10,
    Spend_Per_Tenure: 75.020833,
    Support_Calls_Per_Usage: 0.25,
  };

  beforeEach(async () => {
    mockMlClient = {
      predictSingle: jest.fn(),
      predictBatch: jest.fn(),
      explainPrediction: jest.fn(),
    };
    mockPrisma = {
      predictionRun: {
        create: jest.fn().mockResolvedValue({}),
        findMany: jest.fn().mockResolvedValue([]),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ChurnService,
        {
          provide: MlClientService,
          useValue: mockMlClient,
        },
        {
          provide: PrismaService,
          useValue: mockPrisma,
        },
      ],
    }).compile();

    service = module.get<ChurnService>(ChurnService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('prepareRecord', () => {
    it('should pass through explicit ratios when provided', () => {
      const prepared = service.prepareRecord(sampleValidDto);
      expect(prepared.Spend_Per_Tenure).toBe(75.020833);
      expect(prepared.Support_Calls_Per_Usage).toBe(0.25);
      expect(prepared.Age).toBe(42);
      expect(prepared.Gender).toBe('Female');
    });

    it('should compute ratios automatically if omitted', () => {
      const { Spend_Per_Tenure, Support_Calls_Per_Usage, ...withoutRatios } = sampleValidDto;
      const prepared = service.prepareRecord(withoutRatios as CustomerRecordDto);

      expect(prepared.Spend_Per_Tenure).toBeCloseTo(1800.5 / 24, 4);
      expect(prepared.Support_Calls_Per_Usage).toBeCloseTo(3 / 12, 4);
    });

    it('should avoid division by zero if tenure or usage is zero', () => {
      const zeroMetrics = {
        ...sampleValidDto,
        Tenure: 0,
        'Usage Frequency': 0,
        Spend_Per_Tenure: undefined,
        Support_Calls_Per_Usage: undefined,
      };
      const prepared = service.prepareRecord(zeroMetrics);
      expect(prepared.Spend_Per_Tenure).toBe(1800.5);
      expect(prepared.Support_Calls_Per_Usage).toBe(3);
    });
  });

  describe('predictSingle', () => {
    it('should forward prepared record to ML client and return prediction', async () => {
      const mockResult = {
        prediction: 1,
        prediction_label: 'Churned',
        churn_probability: 0.871234,
        retention_probability: 0.128766,
        message: 'This customer is likely to churn.',
      };
      mockMlClient.predictSingle.mockResolvedValue(mockResult);

      const result = await service.predictSingle(sampleValidDto);
      expect(result).toEqual(mockResult);
      expect(mockMlClient.predictSingle).toHaveBeenCalledWith(
        expect.objectContaining({
          Age: 42,
          Gender: 'Female',
          Tenure: 24,
          'Total Spend': 1800.5,
        }),
      );
    });

    it('should propagate ServiceUnavailableException when ML service is down', async () => {
      mockMlClient.predictSingle.mockRejectedValue(
        new ServiceUnavailableException('ML Service is unreachable'),
      );

      await expect(service.predictSingle(sampleValidDto)).rejects.toThrow(
        ServiceUnavailableException,
      );
    });
  });

  describe('explainSingle', () => {
    it('should forward normalized record to ML client for SHAP explanation', async () => {
      const mockExplanation = {
        model_name: 'Gradient Boosting(Tuned)',
        prediction: 0,
        prediction_label: 'Stayed',
        churn_probability: 0.4528,
        baseline_churn_probability: 0.5608,
        features: [
          {
            feature: 'Support Calls',
            value: 3,
            shap_value: -0.0581,
            impact: 'decreases_churn' as const,
          },
        ],
        interpretation: 'SHAP values represent feature contributions.',
      };
      mockMlClient.explainPrediction.mockResolvedValue(mockExplanation);

      const result = await service.explainSingle(sampleValidDto);
      expect(result).toEqual(mockExplanation);
      expect(mockMlClient.explainPrediction).toHaveBeenCalledWith(
        expect.objectContaining({
          Age: 42,
          Gender: 'Female',
          'Support Calls': 3,
          'Total Spend': 1800.5,
        }),
      );
    });
  });

  describe('predictBatch', () => {
    it('should forward batch of prepared records to ML client and compute summary metrics', async () => {
      const mockBatchResult = {
        count: 2,
        predictions: [
          {
            prediction: 1,
            prediction_label: 'Churned',
            churn_probability: 0.85,
            retention_probability: 0.15,
            message: 'This customer is likely to churn.',
          },
          {
            prediction: 0,
            prediction_label: 'Stayed',
            churn_probability: 0.12,
            retention_probability: 0.88,
            message: 'This customer is likely to stay.',
          },
        ],
      };
      mockMlClient.predictBatch.mockResolvedValue(mockBatchResult);

      const batchDto: BatchPredictDto = {
        records: [sampleValidDto, { ...sampleValidDto, Age: 30 }],
      };

      const result = await service.predictBatch(batchDto);
      expect(result.count).toBe(2);
      expect(result.total_records).toBe(2);
      expect(result.churn_count).toBe(1);
      expect(result.retention_count).toBe(1);
      expect(result.churn_count! + result.retention_count!).toBe(result.total_records);
      expect(result.average_churn_probability).toBeCloseTo((0.85 + 0.12) / 2, 5);
      expect(result.model_name).toBe('Gradient Boosting(Tuned)');
      expect(result.timestamp).toBeDefined();
      expect(result.predictions).toEqual(mockBatchResult.predictions);
      expect(mockMlClient.predictBatch).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({ Age: 42 }),
          expect.objectContaining({ Age: 30 }),
        ]),
      );
    });
  });

  describe('DTO Validation', () => {
    it('should pass validation on valid customer record', async () => {
      const instance = plainToInstance(CustomerRecordDto, sampleValidDto);
      const errors = await validate(instance);
      expect(errors.length).toBe(0);
    });

    it('should fail validation when required numeric field is missing', async () => {
      const invalid = { ...sampleValidDto };
      delete (invalid as any).Age;
      const instance = plainToInstance(CustomerRecordDto, invalid);
      const errors = await validate(instance);
      expect(errors.length).toBeGreaterThan(0);
      expect(errors.some((e) => e.property === 'Age')).toBe(true);
    });

    it('should fail validation when numeric field is a string', async () => {
      const invalid = { ...sampleValidDto, Age: 'forty-two' };
      const instance = plainToInstance(CustomerRecordDto, invalid);
      const errors = await validate(instance);
      expect(errors.length).toBeGreaterThan(0);
      expect(errors.some((e) => e.property === 'Age')).toBe(true);
    });

    it('should fail validation when categorical value is invalid', async () => {
      const invalid = { ...sampleValidDto, Gender: 'Unknown' };
      const instance = plainToInstance(CustomerRecordDto, invalid);
      const errors = await validate(instance);
      expect(errors.length).toBeGreaterThan(0);
      expect(errors.some((e) => e.property === 'Gender')).toBe(true);
    });

    it('should fail validation on empty batch request', async () => {
      const emptyBatch = plainToInstance(BatchPredictDto, { records: [] });
      const errors = await validate(emptyBatch);
      expect(errors.length).toBeGreaterThan(0);
      expect(errors.some((e) => e.property === 'records')).toBe(true);
    });
  });
});
