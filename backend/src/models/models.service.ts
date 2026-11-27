import { Injectable, Logger } from '@nestjs/common';
import { MlClientService, ModelInfoResponse } from '../ml-client/ml-client.service';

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
  evaluationMetrics: Record<string, number>;
  source: string;
}

export interface ModelEvaluationDto {
  modelId: string;
  modelName: string;
  targetColumn: string;
  evaluationMetrics: Record<string, number>;
  predictionClasses: Record<string, string>;
  isRealData: boolean;
  retrievedAt: string;
}

@Injectable()
export class ModelsService {
  private readonly logger = new Logger(ModelsService.name);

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
      isRealData: true,
      retrievedAt: new Date().toISOString(),
    };
  }
}
