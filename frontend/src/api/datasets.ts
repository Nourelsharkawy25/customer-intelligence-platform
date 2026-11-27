import { apiFetch } from './client';
import { BatchPredictionResult } from './churn';

export interface DatasetMetadata {
  id: string;
  key: string;
  name: string;
  pipeline: 'retail-segmentation' | 'churn-prediction' | string;
  purpose: string;
  sourceUrl?: string | null;
  license?: string | null;
  format: string;
  status: 'REGISTERED' | 'FILE_RECEIVED' | 'PROFILED' | string;
  description?: string | null;
  filePath?: string | null;
  rowCount?: number | null;
  columnCount?: number | null;
  missingValues?: number | null;
  duplicateRows?: number | null;
  schemaCompatible?: boolean | null;
  createdAt: string;
  updatedAt: string;
}

export interface DataQualityReport {
  rowCount: number;
  columnCount: number;
  columns: string[];
  missingValuesCount: number;
  duplicateRowCount: number;
  schemaCompatible: boolean;
  requiredColumns: string[];
  missingColumns: string[];
}

export interface UploadDatasetResponse {
  dataset: DatasetMetadata;
  dataQualityReport: DataQualityReport;
  previewRows: Record<string, any>[];
}

export async function fetchDatasets(): Promise<DatasetMetadata[]> {
  return apiFetch<DatasetMetadata[]>('/datasets');
}

export async function fetchDatasetByKey(keyOrId: string): Promise<DatasetMetadata> {
  return apiFetch<DatasetMetadata>(`/datasets/${encodeURIComponent(keyOrId)}`);
}

export async function uploadDataset(file: File): Promise<UploadDatasetResponse> {
  const formData = new FormData();
  formData.append('file', file);
  return apiFetch<UploadDatasetResponse>('/datasets/upload', {
    method: 'POST',
    body: formData,
  });
}

export async function predictDatasetChurn(datasetId: string): Promise<BatchPredictionResult> {
  return apiFetch<BatchPredictionResult>(`/datasets/${encodeURIComponent(datasetId)}/churn/predict`, {
    method: 'POST',
  });
}
