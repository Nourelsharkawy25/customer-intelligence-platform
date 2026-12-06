import { Injectable } from '@nestjs/common';
import {
  MlClientService,
  ModelInfoResponse,
  FeatureImportanceResponse,
} from '../ml-client/ml-client.service';

export interface ModelSummaryDto {
  id: string;
  name: string;
  project: string;
  type: string;
  status: string;
  targetColumn: string;
  numberOfFeatures: number;
  features: string[];
  classes: Record<string, string>;
  positiveClass?: number | string;
  threshold?: number;
  evaluationMetrics: Record<string, number>;
  source: string;
}

export interface ModelEvaluationDto {
  modelId: string;
  modelName: string;
  targetColumn: string;
  evaluationMetrics: Record<string, number>;
  predictionClasses: Record<string, string>;
  positiveClass?: number | string;
  threshold?: number;
  isRealData: boolean;
  retrievedAt: string;
}

@Injectable()
export class ModelsService {
  constructor(private readonly mlClient: MlClientService) {}

  /**
   * Retrieves active models from the ML service
   */
  async getModels(): Promise<ModelSummaryDto[]> {
    const info: ModelInfoResponse = await this.mlClient.getModelInfo();

    return [
      {
        id: 'churn-gradient-boosting-v1',
        name: info.model_name || 'Gradient Boosting(Tuned)',
        project: info.project_name || 'Customer Churn Prediction',
        type: 'supervised-classification',
        status: 'production',
        targetColumn: info.target_column || 'Churn',
        numberOfFeatures: info.number_of_features || (info.expected_feature_names?.length ?? 12),
        features: info.expected_feature_names || [],
        classes: info.prediction_classes || { '0': 'Stayed', '1': 'Churned' },
        positiveClass: info.positive_class ?? 1,
        threshold: info.threshold ?? 0.5,
        evaluationMetrics: info.evaluation_metrics || {},
        source: 'ml-service',
      },
    ];
  }

  /**
   * Retrieves real holdout evaluation metrics for the active model
   */
  async getEvaluation(modelId?: string): Promise<ModelEvaluationDto> {
    const info: ModelInfoResponse = await this.mlClient.getModelInfo();

    return {
      modelId: modelId || 'churn-gradient-boosting-v1',
      modelName: info.model_name || 'Gradient Boosting(Tuned)',
      targetColumn: info.target_column || 'Churn',
      evaluationMetrics: info.evaluation_metrics || {},
      predictionClasses: info.prediction_classes || { '0': 'Stayed', '1': 'Churned' },
      positiveClass: info.positive_class ?? 1,
      threshold: info.threshold ?? 0.5,
      isRealData: true,
      retrievedAt: new Date().toISOString(),
    };
  }

  /**
   * Retrieves global SHAP feature importance from ML service
   */
  async getFeatureImportance(): Promise<FeatureImportanceResponse> {
    return this.mlClient.getFeatureImportance();
  }
}
