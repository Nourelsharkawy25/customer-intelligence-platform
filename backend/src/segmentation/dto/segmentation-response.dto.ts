import { SegmentationClusterCount, SegmentationSkippedRow } from '../segmentation-ml-client.service';

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface SegmentationRunListItem {
  id: string;
  modelName: string;
  inputType: string;
  sourceFilename: string | null;
  snapshotDate: string | null;
  rowsRead: number;
  customersScored: number;
  customersSkipped: number;
  clusterCounts: SegmentationClusterCount[];
  createdAt: Date;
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

export interface SegmentationRunSummary {
  run: {
    id: string;
    modelName: string;
    inputType: string;
    sourceFilename: string | null;
    snapshotDate: string | null;
    createdAt: Date;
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

export interface SegmentationCustomerItem {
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
