import { apiFetch } from './client';

export interface CustomerPredictionInput {
  Age: number;
  Gender: 'Female' | 'Male' | string;
  Tenure: number;
  'Usage Frequency': number;
  'Support Calls': number;
  'Payment Delay': number;
  'Subscription Type': 'Standard' | 'Basic' | 'Premium' | string;
  'Contract Length': 'Annual' | 'Monthly' | 'Quarterly' | string;
  'Total Spend': number;
  'Last Interaction': number;
  Spend_Per_Tenure?: number;
  Support_Calls_Per_Usage?: number;
}

export interface ChurnPredictionResult {
  prediction: 0 | 1;
  prediction_label: 'Stayed' | 'Churned' | string;
  churn_probability: number;
  retention_probability: number;
  message: string;
}

export interface BatchPredictionItem {
  customer_index?: number;
  prediction: 0 | 1;
  prediction_label: string;
  churn_probability: number;
  retention_probability: number;
  message?: string;
}

export interface BatchPredictionResult {
  count?: number;
  total_records?: number;
  churn_count?: number;
  retention_count?: number;
  average_churn_probability?: number;
  predictions: BatchPredictionItem[];
  model_name?: string;
  timestamp?: string;
}

export interface ShapFeatureImpact {
  feature: string;
  value: number | string;
  shap_value: number;
  impact: 'increases_churn' | 'decreases_churn' | 'no_effect';
}

export interface ChurnExplanationResult {
  model_name: string;
  prediction: 0 | 1;
  prediction_label: 'Stayed' | 'Churned' | string;
  churn_probability: number;
  baseline_churn_probability: number;
  features: ShapFeatureImpact[];
  interpretation: string;
}

/**
 * Predict churn for a single customer record with 12 features.
 */
export async function predictChurn(input: CustomerPredictionInput): Promise<ChurnPredictionResult> {
  return apiFetch<ChurnPredictionResult>('/churn/predict', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

/**
 * Explain a single customer churn prediction with SHAP values.
 */
export async function explainChurn(input: CustomerPredictionInput): Promise<ChurnExplanationResult> {
  return apiFetch<ChurnExplanationResult>('/churn/explain', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

/**
 * Predict churn for a batch of customer records.
 */
export async function predictChurnBatch(records: CustomerPredictionInput[]): Promise<BatchPredictionResult> {
  return apiFetch<BatchPredictionResult>('/churn/predict/batch', {
    method: 'POST',
    body: JSON.stringify({ records }),
  });
}
