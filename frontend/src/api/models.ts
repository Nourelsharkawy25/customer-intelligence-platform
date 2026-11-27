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
  evaluationMetrics: Record<string, number>;
  source: string;
}

export interface ModelEvaluation {
  modelId: string;
  modelName: string;
  targetColumn: string;
  evaluationMetrics: Record<string, number>;
  predictionClasses: Record<string, string>;
  isRealData: boolean;
  retrievedAt: string;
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
