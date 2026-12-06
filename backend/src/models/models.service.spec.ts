import { Test, TestingModule } from '@nestjs/testing';
import { ModelsService } from './models.service';
import { MlClientService } from '../ml-client/ml-client.service';
import { ServiceUnavailableException } from '@nestjs/common';

describe('ModelsService', () => {
  let service: ModelsService;
  let mockMlClient: {
    getModelInfo: jest.Mock;
    getFeatureImportance: jest.Mock;
  };

  const sampleModelInfo = {
    project_name: 'Customer Churn Prediction',
    model_name: 'Gradient Boosting(Tuned)',
    target_column: 'Churn',
    prediction_classes: { '0': 'Stayed', '1': 'Churned' },
    positive_class: 1,
    threshold: 0.5,
    features: ['Age', 'Gender', 'Tenure'],
    number_of_features: 12,
    evaluation_metrics: {
      Accuracy: 0.9364,
      Precision: 0.8983,
      Recall: 0.9984,
      'F1 Score': 0.9457,
      'ROC AUC': 0.9536,
    },
  };

  beforeEach(async () => {
    mockMlClient = {
      getModelInfo: jest.fn(),
      getFeatureImportance: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ModelsService,
        {
          provide: MlClientService,
          useValue: mockMlClient,
        },
      ],
    }).compile();

    service = module.get<ModelsService>(ModelsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('getModels', () => {
    it('should return real model metadata from ML service', async () => {
      mockMlClient.getModelInfo.mockResolvedValue(sampleModelInfo);

      const models = await service.getModels();
      expect(models.length).toBe(1);
      expect(models[0].name).toBe('Gradient Boosting(Tuned)');
      expect(models[0].evaluationMetrics['ROC AUC']).toBe(0.9536);
      expect(models[0].positiveClass).toBe(1);
      expect(models[0].threshold).toBe(0.5);
      expect(models[0].status).toBe('production');
    });

    it('should throw ServiceUnavailableException if ML service is unreachable', async () => {
      mockMlClient.getModelInfo.mockRejectedValue(
        new ServiceUnavailableException('ML Service is unreachable'),
      );

      await expect(service.getModels()).rejects.toThrow(ServiceUnavailableException);
    });
  });

  describe('getEvaluation', () => {
    it('should return real holdout evaluation metrics with isRealData flag', async () => {
      mockMlClient.getModelInfo.mockResolvedValue(sampleModelInfo);

      const evaluation = await service.getEvaluation('churn-gradient-boosting-v1');
      expect(evaluation.isRealData).toBe(true);
      expect(evaluation.modelName).toBe('Gradient Boosting(Tuned)');
      expect(evaluation.evaluationMetrics['F1 Score']).toBe(0.9457);
      expect(evaluation.positiveClass).toBe(1);
      expect(evaluation.threshold).toBe(0.5);
      expect(evaluation.retrievedAt).toBeDefined();
    });
  });

  describe('getFeatureImportance', () => {
    it('should return global SHAP feature importance from ML client', async () => {
      const sampleImportance = {
        model_name: 'Gradient Boosting(Tuned)',
        method: 'mean_absolute_shap_value',
        feature_names: ['Support Calls', 'Total Spend'],
        feature_importance: [
          { feature: 'Support Calls', mean_abs_shap_value: 0.1255 },
          { feature: 'Total Spend', mean_abs_shap_value: 0.1001 },
        ],
      };
      mockMlClient.getFeatureImportance.mockResolvedValue(sampleImportance);

      const result = await service.getFeatureImportance();
      expect(result.model_name).toBe('Gradient Boosting(Tuned)');
      expect(result.method).toBe('mean_absolute_shap_value');
      expect(result.feature_importance.length).toBe(2);
      expect(result.feature_importance[0].feature).toBe('Support Calls');
    });
  });
});
