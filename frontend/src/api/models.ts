import { apiFetch } from './client';

export interface ModelSummary {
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

export interface ModelEvaluation {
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

export interface FeatureImportanceItem {
  feature: string;
  mean_abs_shap_value: number;
}

export interface FeatureImportanceResponse {
  model_name: string;
  method: string;
  feature_names: string[];
  feature_importance: FeatureImportanceItem[];
}

/**
 * Fetch all registered active models.
 */
export async function fetchModels(): Promise<ModelSummary[]> {
  return apiFetch<ModelSummary[]>('/models');
}

/**
 * Fetch holdout evaluation metrics for a model.
 */
export async function fetchModelEvaluation(modelId?: string): Promise<ModelEvaluation> {
  const url = modelId ? `/models/evaluation?modelId=${encodeURIComponent(modelId)}` : '/models/evaluation';
  return apiFetch<ModelEvaluation>(url);
}

/**
 * Fetch global SHAP feature importance from the active model.
 */
export async function fetchFeatureImportance(): Promise<FeatureImportanceResponse> {
  return apiFetch<FeatureImportanceResponse>('/models/feature-importance');
}
