import React, { useState, useEffect, useRef } from 'react';
import { NavigationPath } from '../types';
import {
  fetchDatasets,
  uploadDataset,
  predictDatasetChurn,
  DatasetMetadata,
  DataQualityReport,
} from '../api/datasets';
import { BatchPredictionResult } from '../api/churn';
import {
  Database,
  UploadCloud,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Play,
  Table,
  Info,
  ArrowRight,
  Brain,
  FileSpreadsheet,
  Download
} from 'lucide-react';

interface DatasetsViewProps {
  onNavigate: (path: NavigationPath) => void;
}

export const DatasetsView: React.FC<DatasetsViewProps> = ({ onNavigate }) => {
  const [datasets, setDatasets] = useState<DatasetMetadata[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedDatasetKey, setSelectedDatasetKey] = useState<string | null>(null);

  // Upload & Profiling State
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadedQualityReport, setUploadedQualityReport] = useState<DataQualityReport | null>(null);
  const [uploadedPreviewRows, setUploadedPreviewRows] = useState<Record<string, any>[]>([]);
  const [uploadedDataset, setUploadedDataset] = useState<DatasetMetadata | null>(null);

  // Batch Prediction State on Uploaded Dataset
  const [isPredictingBatch, setIsPredictingBatch] = useState<boolean>(false);
  const [batchPredictionResult, setBatchPredictionResult] = useState<BatchPredictionResult | null>(null);
  const [batchPredictionError, setBatchPredictionError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadData = async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await fetchDatasets();
      setDatasets(data);
      if (data.length > 0 && !selectedDatasetKey) {
        setSelectedDatasetKey(data[0].key);
      }
    } catch (err: any) {
      setLoadError(err.message || 'Failed to retrieve datasets from backend.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.toLowerCase().endsWith('.csv')) {
      setUploadError('Only .csv files are supported. Please select a valid CSV file.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setIsUploading(true);
    setUploadError(null);
    setUploadedQualityReport(null);
    setUploadedPreviewRows([]);
    setBatchPredictionResult(null);
    setBatchPredictionError(null);

    try {
      const res = await uploadDataset(file);
      setUploadedDataset(res.dataset);
      setUploadedQualityReport(res.dataQualityReport);
      setUploadedPreviewRows(res.previewRows);
      // Reload registered catalog so the new dataset appears
      await loadData();
      setSelectedDatasetKey(res.dataset.key);
    } catch (err: any) {
      setUploadError(err.message || 'Failed to upload and profile dataset.');
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRunBatchPrediction = async () => {
    if (!uploadedDataset) return;
    setIsPredictingBatch(true);
    setBatchPredictionError(null);
    try {
      const result = await predictDatasetChurn(uploadedDataset.id);
      setBatchPredictionResult(result);
    } catch (err: any) {
      setBatchPredictionError(err.message || 'Batch prediction failed on uploaded dataset.');
    } finally {
      setIsPredictingBatch(false);
    }
  };

  const exportFullResultsCsv = (
    result: BatchPredictionResult,
    previewRows: Record<string, any>[]
  ) => {
    if (!result.predictions || result.predictions.length === 0) return;

    let csvContent = 'Row,Age,Gender,Tenure,Contract Length,Support Calls,Payment Delay,Total Spend,Prediction,Churn Probability (%),Risk Level\n';

    result.predictions.forEach((p, idx) => {
      const orig = previewRows[idx] || {};
      const riskLevel = p.churn_probability >= 0.65 ? 'High Risk' : p.churn_probability >= 0.35 ? 'Medium Risk' : 'Low Risk';
      const predictionLabel = p.prediction === 1 ? 'CHURNED (1)' : 'RETAINED (0)';
      const probPct = (p.churn_probability * 100).toFixed(1);

      csvContent += `${idx + 1},${orig.Age ?? orig.age ?? ''},${orig.Gender ?? orig.gender ?? ''},${orig.Tenure ?? orig.tenure ?? ''},${orig['Contract Length'] ?? orig.contract_length ?? orig.ContractLength ?? ''},${orig['Support Calls'] ?? orig.support_calls ?? orig.SupportCalls ?? ''},${orig['Payment Delay'] ?? orig.payment_delay ?? orig.PaymentDelay ?? ''},${orig['Total Spend'] ?? orig.total_spend ?? orig.TotalSpend ?? ''},${predictionLabel},${probPct},${riskLevel}\n`;
    });

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `churn_batch_results_${result.model_name || 'gradient_boosting'}_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const selectedDataset = datasets.find((d) => d.key === selectedDatasetKey) || datasets[0];

  return (
    <div className="max-w-[1440px] mx-auto w-full space-y-6">
      {/* Header Section */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-outline-variant">
        <div>
          <div className="flex items-center gap-2 font-label-sm text-label-sm text-outline uppercase tracking-wider mb-1">
            <span>Data Ingestion</span>
            <span>/</span>
            <span>Kaggle Benchmark Sync</span>
            <span>/</span>
            <span className="text-primary font-semibold">CSV Quality Profiler</span>
          </div>
          <h1 className="font-headline-xl text-headline-xl text-on-surface tracking-tight font-semibold">
            Registered Datasets &amp; Quality Management
          </h1>
          <p className="font-body-md text-body-md text-on-surface-variant max-w-3xl mt-1">
            Inspect the active Kaggle Churn dataset (505,206 clean records), upload new CSV datasets with automatic quality profiling, and execute batch churn predictions.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            onClick={loadData}
            disabled={isLoading}
            className="h-8 px-3 rounded-lg bg-surface-container-low hover:bg-surface-container text-on-surface font-body-sm text-body-sm font-medium flex items-center gap-1.5 transition-colors border border-outline-variant cursor-pointer disabled:opacity-50"
            type="button"
          >
            <RefreshCw className={`w-4 h-4 text-outline ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh Catalog</span>
          </button>
        </div>
      </div>

      {/* Error Alert Banner */}
      {loadError && (
        <div className="p-4 rounded-xl bg-error/10 border border-error/30 text-on-surface flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-error shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-semibold text-error">Catalog Unavailable</div>
              <div className="text-xs text-on-surface-variant mt-0.5">{loadError}</div>
              <div className="text-[11px] text-outline font-mono mt-1">Endpoint: GET /api/datasets</div>
            </div>
          </div>
          <button
            onClick={loadData}
            className="px-2.5 py-1 text-xs rounded bg-surface-container hover:bg-surface-container-high border border-outline-variant font-medium text-on-surface cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* CSV Dataset Upload & Quality Profiler Card */}
      <div className="p-6 rounded-2xl bg-surface-container-lowest border border-outline-variant shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-outline-variant gap-2">
          <div className="flex items-center gap-2">
            <UploadCloud className="w-5 h-5 text-primary" />
            <div>
              <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                Upload &amp; Profile New Dataset (.csv)
              </h2>
              <p className="font-body-sm text-body-sm text-on-surface-variant">
                Upload comma or semicolon-delimited CSV files to generate a Data Quality Report, preview first 10 rows, and trigger batch inference.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileUpload}
              accept=".csv"
              className="hidden"
            />
            <button
              type="button"
              disabled={isUploading}
              onClick={() => fileInputRef.current?.click()}
              className="px-4 py-2 rounded-lg bg-primary hover:bg-primary/90 text-on-primary font-body-sm text-body-sm font-semibold transition-all shadow-sm active:scale-95 flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <UploadCloud className={`w-4 h-4 ${isUploading ? 'animate-spin' : ''}`} />
              <span>{isUploading ? 'Profiling CSV...' : 'Select CSV File to Upload'}</span>
            </button>
          </div>
        </div>

        {uploadError && (
          <div className="p-4 rounded-xl bg-error/10 border border-error/30 text-on-surface flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-error shrink-0 mt-0.5" />
            <div className="text-xs text-error font-medium">{uploadError}</div>
          </div>
        )}

        {/* Uploaded Quality Report & Preview Section */}
        {uploadedQualityReport && uploadedDataset && (
          <div className="space-y-4 pt-2 animate-in fade-in duration-200">
            {/* Top Quality Metric Badges */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div className="p-3 rounded-xl bg-surface-container-low border border-outline-variant text-center">
                <div className="text-[11px] font-mono uppercase text-outline">Total Rows</div>
                <div className="text-xl font-bold font-mono text-on-surface mt-1">
                  {uploadedQualityReport.rowCount.toLocaleString()}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-surface-container-low border border-outline-variant text-center">
                <div className="text-[11px] font-mono uppercase text-outline">Columns</div>
                <div className="text-xl font-bold font-mono text-on-surface mt-1">
                  {uploadedQualityReport.columnCount}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-surface-container-low border border-outline-variant text-center">
                <div className="text-[11px] font-mono uppercase text-outline">Missing Cells</div>
                <div className={`text-xl font-bold font-mono mt-1 ${uploadedQualityReport.missingValuesCount > 0 ? 'text-amber-400' : 'text-emerald-400'}`}>
                  {uploadedQualityReport.missingValuesCount}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-surface-container-low border border-outline-variant text-center">
                <div className="text-[11px] font-mono uppercase text-outline">Duplicate Rows</div>
                <div className={`text-xl font-bold font-mono mt-1 ${uploadedQualityReport.duplicateRowCount > 0 ? 'text-amber-400' : 'text-emerald-400'}`}>
                  {uploadedQualityReport.duplicateRowCount}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-surface-container-low border border-outline-variant text-center col-span-2 sm:col-span-1">
                <div className="text-[11px] font-mono uppercase text-outline">Schema Compatibility</div>
                <div className={`text-sm font-semibold font-mono mt-1 ${uploadedQualityReport.schemaCompatible ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {uploadedQualityReport.schemaCompatible ? '✓ Model Ready' : '✗ Schema Mismatch'}
                </div>
              </div>
            </div>

            {/* Schema Compatibility Callout */}
            <div className="p-3.5 rounded-xl bg-surface-container-low border border-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div>
                <span className="font-semibold text-on-surface">Model Schema Validation: </span>
                {uploadedQualityReport.schemaCompatible ? (
                  <span className="text-emerald-400">All 10 base Kaggle Churn features are present. Dataset is ready for automated batch scoring.</span>
                ) : (
                  <span className="text-rose-400">
                    Missing required columns: {uploadedQualityReport.missingColumns.join(', ')}
                  </span>
                )}
              </div>

              {uploadedQualityReport.schemaCompatible && (
                <button
                  type="button"
                  onClick={handleRunBatchPrediction}
                  disabled={isPredictingBatch}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-body-sm text-body-sm font-semibold transition-colors flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-50"
                >
                  <Play className={`w-4 h-4 ${isPredictingBatch ? 'animate-spin' : ''}`} />
                  <span>{isPredictingBatch ? 'Scoring Dataset...' : 'Run Batch Churn Prediction'}</span>
                </button>
              )}
            </div>

            {/* Batch Prediction Result Banner */}
            {batchPredictionResult && (() => {
              const preds = batchPredictionResult.predictions || [];
              const totalRecords =
                batchPredictionResult.total_records ?? batchPredictionResult.count ?? preds.length;
              const retentionCount =
                batchPredictionResult.retention_count ??
                preds.filter((p) => p.prediction === 0).length;
              const churnCount =
                batchPredictionResult.churn_count ??
                preds.filter((p) => p.prediction === 1).length;
              const modelName = batchPredictionResult.model_name || 'Gradient Boosting(Tuned)';

              return (
              <div className="p-4 rounded-xl bg-surface-container border border-primary/30 text-on-surface space-y-4">
                <div className="flex items-center justify-between">
                  <div className="font-headline-sm text-label-md font-semibold text-primary flex items-center gap-2">
                    <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                    Batch Prediction Finished &bull; Model: {modelName}
                  </div>
                  <span className="text-xs font-mono text-outline">
                    Total Evaluated: {totalRecords}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono pt-1">
                  <div className="p-2 rounded bg-surface-container-lowest border border-outline-variant">
                    <span className="text-outline">Retained (0): </span>
                    <strong className="text-emerald-400">{retentionCount}</strong>
                  </div>
                  <div className="p-2 rounded bg-surface-container-lowest border border-outline-variant">
                    <span className="text-outline">Churned (1): </span>
                    <strong className="text-rose-400">{churnCount}</strong>
                  </div>
                  <div className="p-2 rounded bg-surface-container-lowest border border-outline-variant">
                    <span className="text-outline">Churn Rate: </span>
                    <strong className="text-primary">
                      {totalRecords > 0
                        ? ((churnCount / totalRecords) * 100).toFixed(1)
                        : '0.0'}%
                    </strong>
                  </div>
                  <div className="p-2 rounded bg-surface-container-lowest border border-outline-variant">
                    <span className="text-outline">Status: </span>
                    <strong className="text-emerald-400">Processed</strong>
                  </div>
                </div>

                {/* Full Results Table - Scrollable */}
                {batchPredictionResult.predictions && batchPredictionResult.predictions.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-primary/20">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <span className="text-xs font-mono text-outline uppercase font-semibold">
                        Full Per-Customer Results ({batchPredictionResult.predictions.length} Records)
                      </span>
                      <button
                        type="button"
                        onClick={() => exportFullResultsCsv(batchPredictionResult, uploadedPreviewRows)}
                        className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-primary hover:bg-primary/90 text-on-primary font-body-sm text-body-sm font-semibold transition-all shadow-sm cursor-pointer shrink-0"
                      >
                        <Download className="w-4 h-4" />
                        <span>Export Results (.csv)</span>
                      </button>
                    </div>
                    <div className="overflow-x-auto overflow-y-auto border border-outline-variant rounded-xl max-h-96">
                      <table className="w-full text-left text-xs font-mono min-w-[800px]">
                        <thead className="bg-surface-container-low text-outline uppercase sticky top-0 border-b border-outline-variant z-10">
                          <tr>
                            <th className="px-3 py-2 text-primary font-bold sticky left-0 bg-surface-container-low z-10">Row #</th>
                            <th className="px-3 py-2 whitespace-nowrap sticky left-[48px] bg-surface-container-low z-10">Age</th>
                            <th className="px-3 py-2 whitespace-nowrap">Gender</th>
                            <th className="px-3 py-2 whitespace-nowrap">Tenure</th>
                            <th className="px-3 py-2 whitespace-nowrap">Contract</th>
                            <th className="px-3 py-2 whitespace-nowrap">Calls</th>
                            <th className="px-3 py-2 whitespace-nowrap">Delay</th>
                            <th className="px-3 py-2 whitespace-nowrap">Total Spend</th>
                            <th className="px-3 py-2 whitespace-nowrap">Prediction</th>
                            <th className="px-3 py-2 whitespace-nowrap">Churn Probability</th>
                            <th className="px-3 py-2 whitespace-nowrap">Risk Level</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-outline-variant">
                          {batchPredictionResult.predictions.map((p, idx) => {
                            const orig = uploadedPreviewRows[idx] || {};
                            const riskLevel = p.churn_probability >= 0.65 ? 'High Risk' : p.churn_probability >= 0.35 ? 'Medium Risk' : 'Low Risk';
                            const riskClass = p.churn_probability >= 0.65 ? 'text-rose-400' : p.churn_probability >= 0.35 ? 'text-amber-400' : 'text-emerald-400';
                            const predictionClass = p.prediction === 1 ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30' : 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30';
                            return (
                              <tr key={idx} className="hover:bg-surface-container-low/50">
                                <td className="px-3 py-2 font-bold text-outline sticky left-0 bg-white dark:bg-surface-container-lowest z-10 border-r border-outline-variant">{idx + 1}</td>
                                <td className="px-3 py-2 whitespace-nowrap sticky left-[48px] bg-white dark:bg-surface-container-lowest z-10">{orig.Age ?? orig.age ?? '—'}</td>
                                <td className="px-3 py-2 whitespace-nowrap">{orig.Gender ?? orig.gender ?? '—'}</td>
                                <td className="px-3 py-2 whitespace-nowrap">{orig.Tenure ?? orig.tenure ?? '—'}m</td>
                                <td className="px-3 py-2 whitespace-nowrap">{orig['Contract Length'] ?? orig.contract_length ?? orig.ContractLength ?? '—'}</td>
                                <td className="px-3 py-2 whitespace-nowrap">{orig['Support Calls'] ?? orig.support_calls ?? orig.SupportCalls ?? '—'}</td>
                                <td className="px-3 py-2 whitespace-nowrap">{orig['Payment Delay'] ?? orig.payment_delay ?? orig.PaymentDelay ?? '—'}d</td>
                                <td className="px-3 py-2 whitespace-nowrap">${orig['Total Spend'] ?? orig.total_spend ?? orig.TotalSpend ?? '—'}</td>
                                <td className="px-3 py-2 whitespace-nowrap">
                                  <span className={`px-2 py-0.5 rounded font-semibold text-[11px] ${predictionClass}`}>
                                    {p.prediction === 1 ? 'CHURNED (1)' : 'RETAINED (0)'}
                                  </span>
                                </td>
                                <td className="px-3 py-2 whitespace-nowrap font-bold text-on-surface">
                                  {(p.churn_probability * 100).toFixed(1)}%
                                </td>
                                <td className="px-3 py-2 whitespace-nowrap">
                                  <span className={`font-semibold ${riskClass}`}>{riskLevel}</span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            );
            })()}

            {batchPredictionError && (
              <div className="p-4 rounded-xl bg-error/10 border border-error/30 text-error text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{batchPredictionError}</span>
              </div>
            )}

            {/* 10-Row Preview Table */}
            {uploadedPreviewRows.length > 0 && (
              <div className="space-y-2 pt-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono text-outline uppercase font-semibold">
                    10-Row Data Preview ({uploadedDataset.name})
                  </span>
                  <span className="text-[11px] font-mono text-outline">
                    Showing first {uploadedPreviewRows.length} rows &bull; {uploadedQualityReport.columns.length} columns
                  </span>
                </div>
                <div className="overflow-x-auto border border-outline-variant rounded-xl max-h-72">
                  <table className="w-full text-left text-xs font-mono">
                    <thead className="bg-surface-container-low text-outline sticky top-0 border-b border-outline-variant">
                      <tr>
                        <th className="px-3 py-2 text-primary font-bold">#</th>
                        {uploadedQualityReport.columns.map((col, idx) => (
                          <th key={idx} className="px-3 py-2 whitespace-nowrap">
                            {col}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant">
                      {uploadedPreviewRows.map((row, rIdx) => (
                        <tr key={rIdx} className="hover:bg-surface-container-low/50">
                          <td className="px-3 py-2 font-bold text-outline">{rIdx + 1}</td>
                          {uploadedQualityReport.columns.map((col, cIdx) => (
                            <td key={cIdx} className="px-3 py-2 whitespace-nowrap text-on-surface">
                              {row[col] ?? ''}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Datasets Table */}
      <div className="p-5 rounded-2xl bg-surface-container-lowest border border-outline-variant shadow-sm space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-outline-variant">
          <div className="flex items-center gap-2">
            <Database className="w-5 h-5 text-primary" />
            <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
              Registered Platform Datasets ({datasets.length})
            </h2>
          </div>
          <span className="text-xs font-mono text-outline">Source: PostgreSQL / Prisma</span>
        </div>

        {isLoading ? (
          <div className="p-8 text-center text-outline">
            <RefreshCw className="w-8 h-8 animate-spin text-primary mx-auto" />
            <div className="text-sm mt-2 font-mono">Loading registered dataset catalog...</div>
          </div>
        ) : datasets.length === 0 ? (
          <div className="p-8 text-center text-outline">
            <FileSpreadsheet className="w-8 h-8 text-outline mx-auto" />
            <div className="text-sm mt-2">No registered datasets found.</div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-surface-container-low text-xs font-mono text-outline uppercase border-b border-outline-variant">
                <tr>
                  <th className="px-4 py-2.5">Dataset Name</th>
                  <th className="px-4 py-2.5">Key Identifier</th>
                  <th className="px-4 py-2.5">Target Pipeline</th>
                  <th className="px-4 py-2.5">Rows</th>
                  <th className="px-4 py-2.5">Format</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant font-mono text-xs">
                {datasets.map((ds) => {
                  const isSelected = selectedDatasetKey === ds.key;
                  return (
                    <tr
                      key={ds.id}
                      onClick={() => setSelectedDatasetKey(ds.key)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-surface-container-high/60'
                          : 'hover:bg-surface-container-low/50'
                      }`}
                    >
                      <td className="px-4 py-3 font-semibold text-on-surface font-sans text-sm">
                        <div className="flex items-center gap-2">
                          <Table className="w-4 h-4 text-primary shrink-0" />
                          {ds.name}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-primary">{ds.key}</td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 rounded bg-surface-container-high text-on-surface-variant font-sans text-xs">
                          {ds.pipeline}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-semibold">
                        {ds.rowCount !== null && ds.rowCount !== undefined
                          ? ds.rowCount.toLocaleString()
                          : '—'}
                      </td>
                      <td className="px-4 py-3 uppercase">{ds.format}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded font-semibold text-[11px] ${
                            ds.status === 'REGISTERED' || ds.status === 'PROFILED'
                              ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                              : 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                          }`}
                        >
                          {ds.status}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {ds.pipeline === 'churn-prediction' ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onNavigate('churn-analysis');
                            }}
                            className="px-2.5 py-1 rounded bg-surface-container hover:bg-surface-container-high border border-outline-variant text-primary font-sans text-xs font-semibold cursor-pointer flex items-center gap-1"
                          >
                            <span>Score Churn</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <span className="text-outline text-xs font-sans">Deferred</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Selected Dataset Detail Inspection Card & Notebook Insights */}
      {selectedDataset && (
        <div className="p-6 rounded-2xl bg-surface-container-lowest border border-outline-variant shadow-sm space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-outline-variant gap-2">
            <div>
              <div className="font-headline-sm text-headline-sm text-on-surface font-semibold flex items-center gap-2">
                <Info className="w-5 h-5 text-primary" />
                Dataset Lineage &amp; Training Details: {selectedDataset.name}
              </div>
              <div className="font-label-sm text-label-sm text-outline font-mono">
                Key: {selectedDataset.key} &bull; Pipeline: {selectedDataset.pipeline}
              </div>
            </div>

            <span
              className={`px-2.5 py-1 rounded-full text-xs font-semibold uppercase ${
                selectedDataset.status === 'REGISTERED' || selectedDataset.status === 'PROFILED'
                  ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                  : 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
              } self-start sm:self-center`}
            >
              Status: {selectedDataset.status}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-surface-container-low border border-outline-variant space-y-2">
              <div className="font-label-sm text-label-sm uppercase text-outline font-semibold">Purpose &amp; Description</div>
              <p className="font-body-sm text-body-sm text-on-surface">{selectedDataset.description}</p>
              <div className="pt-2 text-xs font-mono text-outline">
                Functional Purpose: <span className="text-on-surface font-semibold">{selectedDataset.purpose}</span>
              </div>
              {selectedDataset.sourceUrl && (
                <div className="text-xs font-mono text-outline truncate">
                  Source: <a href={selectedDataset.sourceUrl} target="_blank" rel="noreferrer" className="text-primary hover:underline">{selectedDataset.sourceUrl}</a>
                </div>
              )}
            </div>

            <div className="p-4 rounded-xl bg-surface-container-low border border-outline-variant space-y-2 font-mono text-xs">
              <div className="font-label-sm text-label-sm uppercase text-outline font-semibold font-sans">Technical Attributes</div>
              <div className="flex justify-between py-1 border-b border-outline-variant">
                <span className="text-outline">Row Count</span>
                <span className="text-on-surface font-bold">
                  {selectedDataset.rowCount ? selectedDataset.rowCount.toLocaleString() : 'N/A'}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-outline-variant">
                <span className="text-outline">Column Count</span>
                <span className="text-on-surface font-bold">{selectedDataset.columnCount ?? 'N/A'}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-outline-variant">
                <span className="text-outline">Format</span>
                <span className="text-on-surface uppercase font-bold">{selectedDataset.format}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-outline-variant">
                <span className="text-outline">License</span>
                <span className="text-on-surface">{selectedDataset.license ?? 'Proprietary / Open'}</span>
              </div>
              {selectedDataset.schemaCompatible !== null && (
                <div className="flex justify-between py-1">
                  <span className="text-outline">Schema Compatible</span>
                  <span className={selectedDataset.schemaCompatible ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                    {selectedDataset.schemaCompatible ? 'Yes (Model Ready)' : 'No'}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Kaggle Customer Churn Notebook Lineage Insights */}
          {selectedDataset.key === 'kaggle-customer-churn' && (
            <div className="p-4 rounded-xl bg-surface-container-low border border-primary/20 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-outline-variant">
                <div className="font-headline-sm text-label-md font-semibold text-primary flex items-center gap-2">
                  <Brain className="w-4 h-4 text-primary" />
                  Notebook Data Cleaning &amp; Feature Engineering Insights (customer-churn.ipynb)
                </div>
                <span className="text-xs font-mono text-outline">N = 505,206 clean rows</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-surface-container-lowest border border-outline-variant space-y-1">
                  <div className="font-semibold text-on-surface font-mono">1. Dataset Composition</div>
                  <div className="text-outline">
                    &bull; Training: 440,833 rows (<code>customer_churn_dataset-training-master.csv</code>)<br/>
                    &bull; Testing: 64,374 rows (<code>customer_churn_dataset-testing-master.csv</code>)<br/>
                    &bull; Cleaning: 1 all-null record dropped &rarr; 505,206 records, 0 duplicates.
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-surface-container-lowest border border-outline-variant space-y-1">
                  <div className="font-semibold text-on-surface font-mono">2. Spend_Per_Tenure Ratio</div>
                  <div className="text-outline">
                    Formula: <code>Total Spend / Tenure</code><br/>
                    &bull; Retained Median: <strong>$22.18 / mo</strong><br/>
                    &bull; Churned Median: <strong>$17.36 / mo</strong><br/>
                    Higher cumulative spend over longer tenure indicates sticky customers.
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-surface-container-lowest border border-outline-variant space-y-1">
                  <div className="font-semibold text-on-surface font-mono">3. Support_Calls_Per_Usage</div>
                  <div className="text-outline">
                    Formula: <code>Support Calls / Usage Frequency</code><br/>
                    &bull; Retained Median: <strong>0.10 calls / event</strong><br/>
                    &bull; Churned Median: <strong>0.34 calls / event</strong> (3.4x higher load)<br/>
                    Strongest behavioral friction signal in the training notebook.
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
