
import { apiFetch } from './client';

// --------------------------------------------------
// Types
// --------------------------------------------------

export interface SegmentationClusterInfo {
  cluster: number;
  label: string;
  [key: string]: unknown;
}

export interface SegmentationModelInfo {
  clusters?: SegmentationClusterInfo[];
  [key: string]: unknown;
}

export interface SegmentationClusterCount {
  cluster: number;
  label: string;
  customers: number;
  percentage: number;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface SegmentationRun {
  id: string;
  modelName: string;
  inputType: string;
  sourceFilename: string | null;
  snapshotDate: string | null;
  rowsRead: number;
  customersScored: number;
  customersSkipped: number;
  clusterCounts: SegmentationClusterCount[];
  createdAt: string;
}

export interface SegmentationClusterStatistics {
  cluster: number;
  label: string;
  customers: number;
  percentage: number;
  avgRecencyDays: number | null;
  avgFrequency: number | null;
  avgMonetary: number | null;
  avgTenureDays: number | null;
}

export interface SegmentationSkippedRow {
  row: number;
  customer_id: string | null;
  reason: string;
}

export interface SegmentationRunSummary {
  run: {
    id: string;
    modelName: string;
    inputType: string;
    sourceFilename: string | null;
    snapshotDate: string | null;
    createdAt: string;
  };
  counts: {
    rowsRead: number;
    customersScored: number;
    customersSkipped: number;
    skippedTruncated: boolean;
  };
  clusterCounts: SegmentationClusterCount[];
  clusterStatistics: SegmentationClusterStatistics[];
  warnings: string[];
  cleaning: Record<string, number> | null;
  skipped: SegmentationSkippedRow[];
}

export interface SegmentationCustomer {
  id: string;
  customerId: string | null;
  clusterNumber: number;
  clusterLabel: string;
  recencyDays: number;
  frequency: number;
  monetary: number;
  tenureDays: number;
  country: string | null;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: PaginationMeta;
}

// --------------------------------------------------
// API Functions
// --------------------------------------------------

export async function fetchSegmentationModelInfo() {
  return apiFetch<SegmentationModelInfo>('/segmentation/model-info');
}

export async function fetchSegmentationClusters() {
  return apiFetch<{
    source: 'model' | 'database';
    clusters: SegmentationClusterInfo[];
  }>('/segmentation/clusters');
}

export async function fetchSegmentationRuns(
  page = 1,
  limit = 20,
) {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });

  return apiFetch<PaginatedResponse<SegmentationRun>>(
    `/segmentation/runs?${params.toString()}`,
  );
}

export async function fetchSegmentationRunSummary(runId: string) {
  return apiFetch<SegmentationRunSummary>(
    `/segmentation/runs/${encodeURIComponent(runId)}/summary`,
  );
}

export async function fetchSegmentationCustomers(
  runId: string,
  page = 1,
  limit = 50,
  cluster?: number,
  search?: string,
) {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });

  if (cluster !== undefined) {
    params.set('cluster', String(cluster));
  }

  if (search?.trim()) {
    params.set('search', search.trim());
  }

  return apiFetch<PaginatedResponse<SegmentationCustomer>>(
    `/segmentation/runs/${encodeURIComponent(runId)}/customers?${params.toString()}`,
  );
}

export async function uploadSegmentationCsv(
  file: File,
  snapshotDate?: string,
) {
  const formData = new FormData();
  formData.append('file', file);

  if (snapshotDate) {
    formData.append('snapshot_date', snapshotDate);
  }

  return apiFetch<SegmentationRunSummary>('/segmentation/predict/upload', {
    method: 'POST',
    body: formData,
  });
}
