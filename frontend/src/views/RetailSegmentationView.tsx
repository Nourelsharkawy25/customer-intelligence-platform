
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  BarChart3,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Database,
  FileSpreadsheet,
  RefreshCw,
  Search,
  Sparkles,
  Target,
  Upload,
  Users,
  XCircle,
} from 'lucide-react';
import {
  fetchSegmentationModelInfo,
  fetchSegmentationClusters,
  fetchSegmentationRuns,
  fetchSegmentationRunSummary,
  fetchSegmentationCustomers,
  uploadSegmentationCsv,
  SegmentationModelInfo,
  SegmentationClusterInfo,
  SegmentationRun,
  SegmentationRunSummary,
  SegmentationCustomer,
} from '../api/segmentation';
import { NavigationPath } from '../types';

interface RetailSegmentationViewProps {
  onNavigate: (path: NavigationPath) => void;
}

const PAGE_SIZE = 10;

const formatNumber = (value: number | null | undefined, decimals = 0) => {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';

  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: decimals,
    minimumFractionDigits: decimals,
  }).format(value);
};

const formatDate = (value: string | null | undefined) => {
  if (!value) return '—';

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleString();
};

const getErrorMessage = (error: unknown) => {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
};

const getNumber = (item: SegmentationClusterInfo, key: string) => {
  const value = item[key];
  return typeof value === 'number' ? value : null;
};

const getString = (item: SegmentationClusterInfo, key: string) => {
  const value = item[key];
  return typeof value === 'string' ? value : '';
};

const clusterColors = [
  'bg-amber-500',
  'bg-emerald-500',
  'bg-sky-500',
];

const clusterBackgrounds = [
  'bg-amber-500/10 text-amber-600 border-amber-500/20',
  'bg-emerald-500/10 text-emerald-600 border-emerald-500/20',
  'bg-sky-500/10 text-sky-600 border-sky-500/20',
];

export const RetailSegmentationView: React.FC<RetailSegmentationViewProps> = ({
  onNavigate,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [modelInfo, setModelInfo] = useState<SegmentationModelInfo | null>(null);
  const [clusterProfiles, setClusterProfiles] = useState<SegmentationClusterInfo[]>([]);
  const [runs, setRuns] = useState<SegmentationRun[]>([]);
  const [selectedRunId, setSelectedRunId] = useState('');

  const [summary, setSummary] = useState<SegmentationRunSummary | null>(null);
  const [customers, setCustomers] = useState<SegmentationCustomer[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isLoadingSummary, setIsLoadingSummary] = useState(false);
  const [isLoadingCustomers, setIsLoadingCustomers] = useState(false);

  const [pageError, setPageError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [customerError, setCustomerError] = useState<string | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [snapshotDate, setSnapshotDate] = useState('');

  const [customerPage, setCustomerPage] = useState(1);
  const [customerMeta, setCustomerMeta] = useState({
    page: 1,
    limit: PAGE_SIZE,
    total: 0,
    totalPages: 0,
  });
  const [clusterFilter, setClusterFilter] = useState('all');
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');

  const loadDashboard = useCallback(async (showRefresh = false) => {
    if (showRefresh) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }

    setPageError(null);

    const [modelResult, clustersResult, runsResult] = await Promise.allSettled([
      fetchSegmentationModelInfo(),
      fetchSegmentationClusters(),
      fetchSegmentationRuns(1, 20),
    ]);

    if (modelResult.status === 'fulfilled') {
      setModelInfo(modelResult.value);
    }

    if (clustersResult.status === 'fulfilled') {
      setClusterProfiles(clustersResult.value.clusters);
    }

    if (runsResult.status === 'fulfilled') {
      setRuns(runsResult.value.data);

      setSelectedRunId((current) => {
        if (current && runsResult.value.data.some((run) => run.id === current)) {
          return current;
        }

        return runsResult.value.data[0]?.id ?? '';
      });
    }

    const errors = [modelResult, clustersResult, runsResult]
      .filter((result) => result.status === 'rejected')
      .map((result) => result.status === 'rejected' ? getErrorMessage(result.reason) : '');

    if (errors.length === 3) {
      setPageError(errors.join(' | '));
    } else if (errors.length > 0) {
      setPageError(`Some information could not be loaded: ${errors.join(' | ')}`);
    }

    setIsLoading(false);
    setIsRefreshing(false);
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    if (!selectedRunId) {
      setSummary(null);
      setCustomers([]);
      setCustomerMeta({
        page: 1,
        limit: PAGE_SIZE,
        total: 0,
        totalPages: 0,
      });
      return;
    }

    let cancelled = false;

    const loadSummary = async () => {
      setIsLoadingSummary(true);

      try {
        const result = await fetchSegmentationRunSummary(selectedRunId);

        if (!cancelled) {
          setSummary(result);
        }
      } catch (error) {
        if (!cancelled) {
          setSummary(null);
          setPageError(getErrorMessage(error));
        }
      } finally {
        if (!cancelled) {
          setIsLoadingSummary(false);
        }
      }
    };

    void loadSummary();

    return () => {
      cancelled = true;
    };
  }, [selectedRunId]);

  useEffect(() => {
    if (!selectedRunId) return;

    let cancelled = false;

    const loadCustomers = async () => {
      setIsLoadingCustomers(true);
      setCustomerError(null);

      try {
        const result = await fetchSegmentationCustomers(
          selectedRunId,
          customerPage,
          PAGE_SIZE,
          clusterFilter === 'all' ? undefined : Number(clusterFilter),
          appliedSearch,
        );

        if (!cancelled) {
          setCustomers(result.data);
          setCustomerMeta(result.meta);
        }
      } catch (error) {
        if (!cancelled) {
          setCustomers([]);
          setCustomerError(getErrorMessage(error));
        }
      } finally {
        if (!cancelled) {
          setIsLoadingCustomers(false);
        }
      }
    };

    void loadCustomers();

    return () => {
      cancelled = true;
    };
  }, [selectedRunId, customerPage, clusterFilter, appliedSearch]);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    setUploadError(null);

    if (!file) {
      setSelectedFile(null);
      return;
    }

    if (!file.name.toLowerCase().endsWith('.csv')) {
      setSelectedFile(null);
      setUploadError('Please select a CSV file.');
      event.target.value = '';
      return;
    }

    setSelectedFile(file);
  };

  const handleUpload = async (event: React.FormEvent) => {
    event.preventDefault();

    if (!selectedFile) {
      setUploadError('Please choose a CSV file first.');
      return;
    }

    setIsUploading(true);
    setUploadError(null);
    setPageError(null);

    try {
      const result = await uploadSegmentationCsv(
        selectedFile,
        snapshotDate || undefined,
      );

      setSummary(result);
      setSelectedRunId(result.run.id);
      setCustomerPage(1);
      setClusterFilter('all');
      setSearchInput('');
      setAppliedSearch('');
      setSelectedFile(null);

      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }

      const updatedRuns = await fetchSegmentationRuns(1, 20);
      setRuns(updatedRuns.data);
    } catch (error) {
      setUploadError(getErrorMessage(error));
    } finally {
      setIsUploading(false);
    }
  };

  const handleSearch = (event: React.FormEvent) => {
    event.preventDefault();
    setCustomerPage(1);
    setAppliedSearch(searchInput.trim());
  };

  const handleClusterChange = (value: string) => {
    setClusterFilter(value);
    setCustomerPage(1);
  };

  const evaluation = modelInfo?.evaluation as Record<string, unknown> | undefined;
  const parameters = modelInfo?.parameters as Record<string, unknown> | undefined;
  const features = Array.isArray(modelInfo?.features)
    ? modelInfo.features.filter((item): item is string => typeof item === 'string')
    : [];

  const totalClusterCustomers = useMemo(
    () => clusterProfiles.reduce((total, cluster) => total + (getNumber(cluster, 'customers') ?? 0), 0),
    [clusterProfiles],
  );

  const activeRun = runs.find((run) => run.id === selectedRunId);

  return (
    <div className="max-w-[1440px] mx-auto w-full py-8 px-4 md:px-6 space-y-8">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 text-primary text-sm font-semibold">
            <Sparkles size={16} />
            UNSUPERVISED MACHINE LEARNING
          </div>
          <h1 className="text-3xl md:text-4xl font-semibold text-on-surface tracking-tight">
            Retail Customer Segmentation
          </h1>
          <p className="text-on-surface-variant max-w-2xl">
            Discover customer groups using K-Means clustering and RFM-based behavioral features.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadDashboard(true)}
          disabled={isRefreshing || isLoading}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-outline-variant bg-surface-container-lowest text-on-surface font-medium hover:bg-surface-container-low disabled:opacity-50 transition-colors"
        >
          <RefreshCw size={16} className={isRefreshing ? 'animate-spin' : ''} />
          Refresh data
        </button>
      </div>

      {pageError && (
        <div className="flex items-start gap-3 p-4 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-700">
          <AlertCircle size={20} className="shrink-0 mt-0.5" />
          <p className="text-sm">{pageError}</p>
        </div>
      )}

      {/* Model Overview */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <BrainIcon />
          <h2 className="text-xl font-semibold text-on-surface">Model Overview</h2>
        </div>

        {isLoading ? (
          <div className="p-8 rounded-2xl border border-outline-variant bg-surface-container-lowest text-center text-on-surface-variant">
            <RefreshCw className="animate-spin mx-auto mb-2" />
            Loading model information...
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              <MetricCard
                icon={<Target size={20} />}
                label="Algorithm"
                value={String(modelInfo?.model_name ?? 'KMeans')}
                detail={`${formatNumber(Number(modelInfo?.n_clusters ?? 3))} clusters`}
              />
              <MetricCard
                icon={<Users size={20} />}
                label="Training customers"
                value={formatNumber(Number(modelInfo?.training_customers ?? 0))}
                detail="Customers used during training"
              />
              <MetricCard
                icon={<Activity size={20} />}
                label="Silhouette score"
                value={formatNumber(typeof evaluation?.silhouette_score === 'number' ? evaluation.silhouette_score : null, 3)}
                detail="Cluster separation quality"
              />
              <MetricCard
                icon={<Sparkles size={20} />}
                label="Stability (ARI)"
                value={formatNumber(typeof evaluation?.mean_stability_ari === 'number' ? evaluation.mean_stability_ari : null, 3)}
                detail="Mean clustering stability"
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2 p-5 rounded-2xl border border-outline-variant bg-surface-container-lowest space-y-4">
                <div className="flex items-center gap-2 font-semibold text-on-surface">
                  <Database size={18} className="text-primary" />
                  Model configuration
                </div>

                <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
                  <InfoItem label="Initialization" value={String(parameters?.init ?? '—')} />
                  <InfoItem label="N init" value={String(parameters?.n_init ?? '—')} />
                  <InfoItem label="Max iterations" value={String(parameters?.max_iter ?? '—')} />
                  <InfoItem label="Random state" value={String(parameters?.random_state ?? '—')} />
                  <InfoItem label="Preprocessing" value={String((modelInfo?.preprocessing as Record<string, unknown> | undefined)?.method ?? '—')} />
                  <InfoItem label="Observation cutoff" value={String(modelInfo?.observation_cutoff ?? '—')} />
                </div>

                <div className="pt-3 border-t border-outline-variant">
                  <p className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant mb-2">
                    Input features
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {features.map((feature) => (
                      <span key={feature} className="px-3 py-1.5 rounded-lg bg-primary/10 text-primary text-xs font-medium">
                        {feature}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="p-5 rounded-2xl border border-outline-variant bg-surface-container-lowest space-y-3">
                <h3 className="font-semibold text-on-surface">Additional evaluation</h3>
                <InfoItem
                  label="Davies-Bouldin"
                  value={formatNumber(typeof evaluation?.davies_bouldin_score === 'number' ? evaluation.davies_bouldin_score : null, 3)}
                />
                <InfoItem
                  label="Calinski-Harabasz"
                  value={formatNumber(typeof evaluation?.calinski_harabasz_score === 'number' ? evaluation.calinski_harabasz_score : null, 2)}
                />
                <InfoItem
                  label="Scikit-learn"
                  value={String(modelInfo?.sklearn_version ?? '—')}
                />
              </div>
            </div>
          </>
        )}
      </section>

      {/* Upload */}
      <section className="p-5 md:p-6 rounded-2xl border border-outline-variant bg-surface-container-lowest space-y-5">
        <div className="flex items-start gap-3">
          <div className="p-3 rounded-xl bg-primary/10 text-primary">
            <Upload size={22} />
          </div>
          <div>
            <h2 className="text-xl font-semibold text-on-surface">Run customer segmentation</h2>
            <p className="text-sm text-on-surface-variant mt-1">
              Upload a transaction-level CSV or a customer-features CSV to classify customers.
            </p>
          </div>
        </div>

        <form onSubmit={handleUpload} className="grid grid-cols-1 lg:grid-cols-[1fr_220px_auto] gap-4 items-end">
          <div className="space-y-2">
            <label className="text-sm font-medium text-on-surface">CSV file</label>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleFileChange}
              className="block w-full text-sm text-on-surface-variant file:mr-4 file:rounded-lg file:border-0 file:bg-primary/10 file:px-4 file:py-2.5 file:text-primary file:font-semibold hover:file:bg-primary/20"
            />
            {selectedFile && (
              <p className="text-xs text-on-surface-variant flex items-center gap-1.5">
                <FileSpreadsheet size={14} />
                {selectedFile.name} · {formatNumber(selectedFile.size / 1024, 1)} KB
              </p>
            )}
          </div>

          <div className="space-y-2">
            <label htmlFor="snapshot-date" className="text-sm font-medium text-on-surface">
              Snapshot date (optional)
            </label>
            <input
              id="snapshot-date"
              type="date"
              value={snapshotDate}
              onChange={(event) => setSnapshotDate(event.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-outline-variant bg-surface text-on-surface text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={!selectedFile || isUploading}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-primary text-on-primary font-semibold hover:opacity-90 disabled:opacity-50 transition-opacity"
          >
            {isUploading ? <RefreshCw size={17} className="animate-spin" /> : <BarChart3 size={17} />}
            {isUploading ? 'Processing...' : 'Run segmentation'}
          </button>
        </form>

        {uploadError && (
          <div className="flex items-start gap-2 text-sm text-red-600">
            <XCircle size={17} className="shrink-0 mt-0.5" />
            {uploadError}
          </div>
        )}

        <p className="text-xs text-on-surface-variant">
          Accepted format: CSV · Maximum file size: 100 MB · Required columns depend on the input format.
        </p>
      </section>

      {/* Current Run Results */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-on-surface">Segmentation results</h2>
            <p className="text-sm text-on-surface-variant mt-1">
              {summary?.run.sourceFilename ?? 'Select a previous run or upload a new CSV'}
            </p>
          </div>

          {runs.length > 0 && (
            <select
              value={selectedRunId}
              onChange={(event) => {
                setSelectedRunId(event.target.value);
                setCustomerPage(1);
                setClusterFilter('all');
                setAppliedSearch('');
                setSearchInput('');
              }}
              className="max-w-full sm:max-w-sm px-3 py-2.5 rounded-xl border border-outline-variant bg-surface-container-lowest text-sm text-on-surface"
            >
              {runs.map((run) => (
                <option key={run.id} value={run.id}>
                  {run.sourceFilename ?? run.id} — {formatDate(run.createdAt)}
                </option>
              ))}
            </select>
          )}
        </div>

        {!selectedRunId && !isLoading && (
          <div className="p-8 rounded-2xl border border-dashed border-outline-variant text-center text-on-surface-variant">
            <FileSpreadsheet size={32} className="mx-auto mb-3 opacity-60" />
            No segmentation runs yet. Upload a CSV file to get started.
          </div>
        )}

        {isLoadingSummary && (
          <div className="p-6 rounded-2xl border border-outline-variant bg-surface-container-lowest text-center text-on-surface-variant">
            <RefreshCw size={20} className="animate-spin mx-auto mb-2" />
            Loading run results...
          </div>
        )}

        {summary && !isLoadingSummary && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <MetricCard
                icon={<FileSpreadsheet size={20} />}
                label="Rows read"
                value={formatNumber(summary.counts.rowsRead)}
                detail="Total input rows"
              />
              <MetricCard
                icon={<CheckCircle2 size={20} />}
                label="Customers scored"
                value={formatNumber(summary.counts.customersScored)}
                detail="Successfully assigned to clusters"
              />
              <MetricCard
                icon={<AlertCircle size={20} />}
                label="Customers skipped"
                value={formatNumber(summary.counts.customersSkipped)}
                detail="Rows not included in prediction"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {summary.clusterStatistics.map((cluster) => (
                <div key={cluster.cluster} className="p-5 rounded-2xl border border-outline-variant bg-surface-container-lowest space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className={`inline-flex px-2.5 py-1 rounded-lg border text-xs font-semibold ${clusterBackgrounds[cluster.cluster % 3]}`}>
                        Cluster {cluster.cluster}
                      </span>
                      <h3 className="font-semibold text-on-surface mt-2">{cluster.label}</h3>
                    </div>
                    <div className="text-right">
                      <p className="text-2xl font-semibold text-on-surface tabular-nums">
                        {formatNumber(cluster.customers)}
                      </p>
                      <p className="text-xs text-on-surface-variant">customers</p>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-xs text-on-surface-variant">
                      <span>Share of customers</span>
                      <span>{formatNumber(cluster.percentage, 2)}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-surface-container-high overflow-hidden">
                      <div
                        className={`h-full rounded-full ${clusterColors[cluster.cluster % 3]}`}
                        style={{ width: `${Math.min(100, Math.max(0, cluster.percentage))}%` }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-3 border-t border-outline-variant">
                    <SmallStat label="Avg. Recency" value={`${formatNumber(cluster.avgRecencyDays, 1)} days`} />
                    <SmallStat label="Avg. Frequency" value={formatNumber(cluster.avgFrequency, 2)} />
                    <SmallStat label="Avg. Monetary" value={formatNumber(cluster.avgMonetary, 2)} />
                    <SmallStat label="Avg. Tenure" value={`${formatNumber(cluster.avgTenureDays, 1)} days`} />
                  </div>
                </div>
              ))}
            </div>

            {(summary.warnings.length > 0 || summary.skipped.length > 0) && (
              <div className="p-5 rounded-2xl border border-amber-500/30 bg-amber-500/5 space-y-3">
                <h3 className="font-semibold text-on-surface flex items-center gap-2">
                  <AlertCircle size={18} className="text-amber-600" />
                  Processing notes
                </h3>

                {summary.warnings.map((warning, index) => (
                  <p key={`warning-${index}`} className="text-sm text-on-surface-variant">
                    {warning}
                  </p>
                ))}

                {summary.skipped.map((row) => (
                  <p key={`${row.row}-${row.customer_id ?? 'unknown'}`} className="text-sm text-on-surface-variant">
                    Row {row.row}: {row.customer_id ?? 'Unknown customer'} — {row.reason}
                  </p>
                ))}

                {summary.counts.skippedTruncated && (
                  <p className="text-xs text-on-surface-variant">
                    Only a limited number of skipped rows are displayed.
                  </p>
                )}
              </div>
            )}
          </>
        )}
      </section>

      {/* Model Cluster Profiles */}
      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-semibold text-on-surface">Model cluster profiles</h2>
          <p className="text-sm text-on-surface-variant mt-1">
            Reference profiles learned during model training.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {clusterProfiles.map((cluster) => (
            <div key={cluster.cluster} className="p-5 rounded-2xl border border-outline-variant bg-surface-container-lowest space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className={`px-2.5 py-1 rounded-lg border text-xs font-semibold ${clusterBackgrounds[cluster.cluster % 3]}`}>
                  Cluster {cluster.cluster}
                </span>
                <span className="text-xs text-on-surface-variant">
                  {formatNumber(getNumber(cluster, 'customers'))} training customers
                </span>
              </div>

              <h3 className="font-semibold text-on-surface">{cluster.label}</h3>
              <p className="text-sm text-on-surface-variant min-h-12">
                {getString(cluster, 'description')}
              </p>

              <div className="grid grid-cols-2 gap-3 pt-3 border-t border-outline-variant">
                <SmallStat label="Median recency" value={`${formatNumber(getNumber(cluster, 'median_recency_days'))} days`} />
                <SmallStat label="Median frequency" value={formatNumber(getNumber(cluster, 'median_frequency'))} />
                <SmallStat label="Median monetary" value={formatNumber(getNumber(cluster, 'median_monetary'), 2)} />
                <SmallStat label="Avg. order value" value={formatNumber(getNumber(cluster, 'median_average_order_value'), 2)} />
              </div>
            </div>
          ))}
        </div>

        {clusterProfiles.length > 0 && (
          <p className="text-xs text-on-surface-variant">
            Profiles are provided by the trained model. Training profile total: {formatNumber(totalClusterCustomers)} customers.
          </p>
        )}
      </section>

      {/* Customer Explorer */}
      <section className="rounded-2xl border border-outline-variant bg-surface-container-lowest overflow-hidden">
        <div className="p-5 md:p-6 border-b border-outline-variant space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold text-on-surface">Customer explorer</h2>
              <p className="text-sm text-on-surface-variant mt-1">
                Browse scored customers from the selected run.
              </p>
            </div>
            <span className="inline-flex items-center gap-2 text-sm text-on-surface-variant">
              <Users size={16} />
              {formatNumber(customerMeta.total)} customers
            </span>
          </div>

          <div className="flex flex-col md:flex-row gap-3">
            <form onSubmit={handleSearch} className="flex-1 flex gap-2">
              <div className="relative flex-1">
                <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant" />
                <input
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                  placeholder="Search customer ID or country..."
                  className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-outline-variant bg-surface text-sm text-on-surface"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2.5 rounded-xl bg-primary text-on-primary text-sm font-semibold"
              >
                Search
              </button>
            </form>

            <select
              value={clusterFilter}
              onChange={(event) => handleClusterChange(event.target.value)}
              className="md:w-52 px-3 py-2.5 rounded-xl border border-outline-variant bg-surface text-sm text-on-surface"
            >
              <option value="all">All clusters</option>
              {clusterProfiles.map((cluster) => (
                <option key={cluster.cluster} value={cluster.cluster}>
                  Cluster {cluster.cluster} — {cluster.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {customerError && (
          <div className="p-4 text-sm text-red-600 flex items-center gap-2">
            <AlertCircle size={17} />
            {customerError}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-surface-container-low text-on-surface-variant">
              <tr>
                <th className="px-5 py-3 font-semibold">Customer ID</th>
                <th className="px-5 py-3 font-semibold">Cluster</th>
                <th className="px-5 py-3 font-semibold text-right">Recency</th>
                <th className="px-5 py-3 font-semibold text-right">Frequency</th>
                <th className="px-5 py-3 font-semibold text-right">Monetary</th>
                <th className="px-5 py-3 font-semibold text-right">Tenure</th>
                <th className="px-5 py-3 font-semibold">Country</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {isLoadingCustomers ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-on-surface-variant">
                    <RefreshCw size={20} className="animate-spin mx-auto mb-2" />
                    Loading customers...
                  </td>
                </tr>
              ) : customers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-on-surface-variant">
                    No customers found for this selection.
                  </td>
                </tr>
              ) : (
                customers.map((customer) => (
                  <tr key={customer.id} className="hover:bg-surface-container-low/70 transition-colors">
                    <td className="px-5 py-3 font-medium text-on-surface">
                      {customer.customerId ?? '—'}
                    </td>
                    <td className="px-5 py-3">
                      <span className={`inline-flex px-2.5 py-1 rounded-lg border text-xs font-semibold ${clusterBackgrounds[customer.clusterNumber % 3]}`}>
                        {customer.clusterLabel}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right tabular-nums">{formatNumber(customer.recencyDays, 1)}</td>
                    <td className="px-5 py-3 text-right tabular-nums">{formatNumber(customer.frequency, 2)}</td>
                    <td className="px-5 py-3 text-right tabular-nums">{formatNumber(customer.monetary, 2)}</td>
                    <td className="px-5 py-3 text-right tabular-nums">{formatNumber(customer.tenureDays, 1)}</td>
                    <td className="px-5 py-3 text-on-surface-variant">{customer.country ?? '—'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 border-t border-outline-variant">
          <p className="text-xs text-on-surface-variant">
            Page {customerMeta.page} of {Math.max(customerMeta.totalPages, 1)}
            {' · '}
            Showing {customers.length} of {formatNumber(customerMeta.total)}
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCustomerPage((page) => Math.max(1, page - 1))}
              disabled={customerPage <= 1 || isLoadingCustomers}
              className="p-2 rounded-lg border border-outline-variant text-on-surface hover:bg-surface-container-low disabled:opacity-40"
              aria-label="Previous page"
            >
              <ChevronLeft size={18} />
            </button>
            <button
              type="button"
              onClick={() => setCustomerPage((page) => Math.min(customerMeta.totalPages, page + 1))}
              disabled={customerPage >= customerMeta.totalPages || isLoadingCustomers || customerMeta.totalPages === 0}
              className="p-2 rounded-lg border border-outline-variant text-on-surface hover:bg-surface-container-low disabled:opacity-40"
              aria-label="Next page"
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
      </section>

      {/* Run Information */}
      {activeRun && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-on-surface-variant">
          <span className="inline-flex items-center gap-1.5">
            <Clock size={14} />
            Run created: {formatDate(activeRun.createdAt)}
          </span>
          <span>Run ID: {activeRun.id}</span>
        </div>
      )}

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => onNavigate('datasets')}
          className="text-sm text-primary hover:underline font-medium"
        >
          View datasets
        </button>
      </div>
    </div>
  );
};

const BrainIcon = () => (
  <div className="p-2 rounded-lg bg-primary/10 text-primary">
    <Sparkles size={18} />
  </div>
);

interface MetricCardProps {
  icon: React.ReactNode;
  label: string;
  value: string;
  detail: string;
}

const MetricCard: React.FC<MetricCardProps> = ({ icon, label, value, detail }) => (
  <div className="p-5 rounded-2xl border border-outline-variant bg-surface-container-lowest space-y-3">
    <div className="flex items-center justify-between">
      <span className="text-sm text-on-surface-variant">{label}</span>
      <span className="text-primary">{icon}</span>
    </div>
    <p className="text-2xl font-semibold text-on-surface tabular-nums">{value}</p>
    <p className="text-xs text-on-surface-variant">{detail}</p>
  </div>
);

const InfoItem: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="space-y-1">
    <p className="text-xs text-on-surface-variant">{label}</p>
    <p className="text-sm font-medium text-on-surface break-words">{value}</p>
  </div>
);

const SmallStat: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="space-y-1">
    <p className="text-xs text-on-surface-variant">{label}</p>
    <p className="text-sm font-semibold text-on-surface tabular-nums">{value}</p>
  </div>
);
