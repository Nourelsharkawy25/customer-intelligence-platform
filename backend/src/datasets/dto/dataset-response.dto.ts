export interface DatasetMetadataDto {
  id: string;
  key: string;
  name: string;
  pipeline: 'retail-segmentation' | 'churn-prediction' | string;
  purpose: string;
  sourceUrl?: string | null;
  license?: string | null;
  format: string;
  status: string;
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

export interface DataQualityReportDto {
  rowCount: number;
  columnCount: number;
  columns: string[];
  missingValuesCount: number;
  duplicateRowCount: number;
  schemaCompatible: boolean;
  requiredColumns: string[];
  missingColumns: string[];
}

export interface UploadDatasetResponseDto {
  dataset: DatasetMetadataDto;
  dataQualityReport: DataQualityReportDto;
  previewRows: Record<string, any>[];
}
