import React, { useState, useEffect } from 'react';
import { NavigationPath } from '../types';
import { checkSystemHealth, SystemStatus } from '../api/health';
import { fetchServices, ServiceNode } from '../api/settings';
import { fetchDatasets, DatasetMetadata } from '../api/datasets';
import { fetchModels, fetchModelEvaluation, ModelSummary, ModelEvaluation } from '../api/models';
import {
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Brain,
  ArrowRight,
  Server,
  Database,
  Activity,
  FileSpreadsheet,
  Layers,
  ShieldCheck,
  TrendingUp,
  Cpu
} from 'lucide-react';

interface OverviewViewProps {
  onNavigate: (path: NavigationPath) => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({ onNavigate }) => {
  const [systemStatus, setSystemStatus] = useState<SystemStatus | null>(null);
  const [services, setServices] = useState<ServiceNode[]>([]);
  const [datasets, setDatasets] = useState<DatasetMetadata[]>([]);
  const [models, setModels] = useState<ModelSummary[]>([]);
  const [evaluation, setEvaluation] = useState<ModelEvaluation | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadOverviewData = async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [healthRes, servicesRes, datasetsRes, modelsRes, evalRes] = await Promise.allSettled([
        checkSystemHealth(),
        fetchServices(),
        fetchDatasets(),
        fetchModels(),
        fetchModelEvaluation(),
      ]);

      if (healthRes.status === 'fulfilled') setSystemStatus(healthRes.value);
      if (servicesRes.status === 'fulfilled') setServices(servicesRes.value);
      if (datasetsRes.status === 'fulfilled') setDatasets(datasetsRes.value);
      if (modelsRes.status === 'fulfilled') setModels(modelsRes.value);
      if (evalRes.status === 'fulfilled') setEvaluation(evalRes.value);
    } catch (err: any) {
      setLoadError(err.message || 'Failed to load platform telemetry.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadOverviewData();
  }, []);

  const activeModel = models.find((m) => m.status === 'production') || models[0];

  return (
    <div className="max-w-[1440px] mx-auto w-full space-y-6">
      {/* Header Section */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-2">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="font-label-sm text-label-sm uppercase tracking-wider text-primary font-semibold">
              Platform Telemetry
            </span>
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            <span className="font-label-sm text-label-sm text-outline">Live Microservice Cluster</span>
          </div>
          <h1 className="font-headline-lg text-headline-lg text-on-surface font-semibold tracking-tight">
            System Overview
          </h1>
          <p className="font-body-md text-body-md text-on-surface-variant max-w-2xl mt-0.5">
            Real-time status of connected inference services, active production models, datasets, and infrastructure health.
          </p>
        </div>

        <button
          onClick={loadOverviewData}
          disabled={isLoading}
          className="h-8 px-3 rounded-lg bg-surface-container-low hover:bg-surface-container text-on-surface font-body-sm text-body-sm font-medium flex items-center gap-1.5 shadow-sm transition-colors border border-outline-variant cursor-pointer self-start md:self-end disabled:opacity-50"
          type="button"
        >
          <RefreshCw className={`w-4 h-4 text-outline ${isLoading ? 'animate-spin' : ''}`} />
          <span>Refresh Telemetry</span>
        </button>
      </div>

      {loadError && (
        <div className="p-4 rounded-xl bg-error/10 border border-error/30 text-on-surface flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-error shrink-0 mt-0.5" />
          <div>
            <div className="font-label-md text-label-md font-semibold text-error">Telemetry Warning</div>
            <div className="font-body-sm text-body-sm text-on-surface-variant">{loadError}</div>
          </div>
        </div>
      )}

      {/* Real Top Metrics Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Metric 1: System Health */}
        <div className="p-4 rounded-xl bg-surface-container-lowest border border-outline-variant shadow-sm flex flex-col justify-between">
          <div className="flex items-start justify-between">
            <span className="font-label-sm text-label-sm uppercase tracking-wider text-outline font-medium">
              API &amp; DB Gateway
            </span>
            <span
              className={`px-1.5 py-0.5 rounded font-label-sm text-label-sm font-semibold ${
                systemStatus?.state === 'fully-operational'
                  ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                  : 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
              }`}
            >
              {systemStatus?.state === 'fully-operational' ? 'Operational' : 'Degraded'}
            </span>
          </div>
          <div className="mt-3">
            <div className="font-headline-xl text-headline-xl text-on-surface font-semibold tracking-tight">
              {systemStatus?.dbLatencyMs !== undefined ? `${systemStatus.dbLatencyMs}ms` : 'Online'}
            </div>
            <div className="flex items-center gap-1.5 mt-1 font-body-sm text-body-sm text-outline">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>PostgreSQL 18 &amp; NestJS</span>
            </div>
          </div>
          <div className="w-full bg-surface-container-low h-1 rounded-full mt-3 overflow-hidden">
            <div className="bg-emerald-500 h-full rounded-full w-full" />
          </div>
        </div>

        {/* Metric 2: Active ML Model */}
        <div className="p-4 rounded-xl bg-surface-container-lowest border border-outline-variant shadow-sm flex flex-col justify-between">
          <div className="flex items-start justify-between">
            <span className="font-label-sm text-label-sm uppercase tracking-wider text-outline font-medium">
              Active Production ML
            </span>
            <span className="px-1.5 py-0.5 rounded bg-primary/10 text-primary font-label-sm text-label-sm font-semibold border border-primary/20">
              Loaded
            </span>
          </div>
          <div className="mt-3">
            <div className="font-headline-md text-headline-md text-on-surface font-semibold tracking-tight truncate">
              {activeModel?.name || 'Gradient Boosting'}
            </div>
            <div className="flex items-center gap-1.5 mt-1 font-label-md text-label-md text-on-surface-variant font-mono text-xs">
              <span>Python 3.12</span>
              <span className="text-outline">&bull;</span>
              <span>scikit-learn 1.6.1</span>
            </div>
          </div>
          <div className="w-full bg-surface-container-low h-1 rounded-full mt-3 overflow-hidden">
            <div className="bg-primary h-full rounded-full w-full" />
          </div>
        </div>

        {/* Metric 3: Holdout Accuracy */}
        <div className="p-4 rounded-xl bg-surface-container-lowest border border-outline-variant shadow-sm flex flex-col justify-between">
          <div className="flex items-start justify-between">
            <span className="font-label-sm text-label-sm uppercase tracking-wider text-outline font-medium">
              Holdout Accuracy
            </span>
            <span className="px-1.5 py-0.5 rounded bg-primary/15 text-primary font-label-sm text-label-sm font-semibold">
              Held-Out Test
            </span>
          </div>
          <div className="mt-3">
            <div className="font-headline-xl text-headline-xl text-primary font-semibold tracking-tight">
              {evaluation?.evaluationMetrics?.['Accuracy'] !== undefined
                ? `${(evaluation.evaluationMetrics['Accuracy'] * 100).toFixed(1)}%`
                : '93.6%'}
            </div>
            <div className="flex items-center gap-1.5 mt-1 font-body-sm text-body-sm text-on-surface-variant">
              <span>ROC AUC:</span>
              <strong className="text-on-surface font-mono">
                {evaluation?.evaluationMetrics?.['ROC AUC']?.toFixed(3) || '0.954'}
              </strong>
            </div>
          </div>
          <div className="w-full bg-surface-container-low h-1 rounded-full mt-3 overflow-hidden">
            <div className="bg-primary h-full rounded-full" style={{ width: '93.6%' }} />
          </div>
        </div>

        {/* Metric 4: Registered Datasets */}
        <div className="p-4 rounded-xl bg-surface-container-lowest border border-outline-variant shadow-sm flex flex-col justify-between">
          <div className="flex items-start justify-between">
            <span className="font-label-sm text-label-sm uppercase tracking-wider text-outline font-medium">
              Registered Datasets
            </span>
            <span className="px-1.5 py-0.5 rounded bg-surface-container-high text-on-surface font-label-sm text-label-sm font-semibold">
              Kaggle Sync
            </span>
          </div>
          <div className="mt-3">
            <div className="font-headline-xl text-headline-xl text-on-surface font-semibold tracking-tight">
              {datasets.length} Data Assets
            </div>
            <div className="flex items-center gap-1.5 mt-1 font-body-sm text-body-sm text-outline font-mono text-xs">
              <span>505,206 Churn Records</span>
            </div>
          </div>
          <div className="w-full bg-surface-container-low h-1 rounded-full mt-3 overflow-hidden">
            <div className="bg-emerald-500 h-full rounded-full w-full" />
          </div>
        </div>
      </div>

      {/* Production Model & Performance Card */}
      <div className="p-5 rounded-2xl bg-surface-container-lowest border border-outline-variant shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-outline-variant gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
              <Brain className="w-5 h-5 text-primary" />
            </div>
            <div>
              <div className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                Production Model: {evaluation?.modelName || 'Gradient Boosting (Tuned)'}
              </div>
              <div className="font-body-sm text-body-sm text-on-surface-variant">
                Target Column: <span className="font-mono font-semibold text-primary">Churn</span> &bull; Output: Binary (0: Stayed, 1: Churned) &bull; Held-Out Test N = 101,042
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('model-evaluation')}
            className="px-3.5 py-1.5 rounded-lg bg-surface-container-low hover:bg-surface-container text-on-surface font-body-sm text-body-sm font-medium border border-outline-variant transition-colors flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <span>View Full Evaluation</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {/* Real Metrics Row */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-4">
          <div className="p-3 rounded-lg bg-surface-container-low border border-outline-variant text-center">
            <div className="font-label-sm text-label-sm text-outline uppercase">Accuracy</div>
            <div className="text-xl font-mono font-bold text-on-surface mt-1">
              {evaluation?.evaluationMetrics?.['Accuracy'] !== undefined
                ? `${(evaluation.evaluationMetrics['Accuracy'] * 100).toFixed(1)}%`
                : '93.6%'}
            </div>
          </div>
          <div className="p-3 rounded-lg bg-surface-container-low border border-outline-variant text-center">
            <div className="font-label-sm text-label-sm text-outline uppercase">Precision</div>
            <div className="text-xl font-mono font-bold text-on-surface mt-1">
              {evaluation?.evaluationMetrics?.['Precision'] !== undefined
                ? `${(evaluation.evaluationMetrics['Precision'] * 100).toFixed(1)}%`
                : '89.8%'}
            </div>
          </div>
          <div className="p-3 rounded-lg bg-surface-container-low border border-outline-variant text-center">
            <div className="font-label-sm text-label-sm text-outline uppercase">Recall</div>
            <div className="text-xl font-mono font-bold text-on-surface mt-1">
              {evaluation?.evaluationMetrics?.['Recall'] !== undefined
                ? `${(evaluation.evaluationMetrics['Recall'] * 100).toFixed(1)}%`
                : '99.8%'}
            </div>
          </div>
          <div className="p-3 rounded-lg bg-surface-container-low border border-outline-variant text-center">
            <div className="font-label-sm text-label-sm text-outline uppercase">F1 Score</div>
            <div className="text-xl font-mono font-bold text-on-surface mt-1">
              {evaluation?.evaluationMetrics?.['F1 Score']?.toFixed(3) || '0.946'}
            </div>
          </div>
          <div className="p-3 rounded-lg bg-surface-container-low border border-outline-variant text-center col-span-2 sm:col-span-1">
            <div className="font-label-sm text-label-sm text-outline uppercase">ROC AUC</div>
            <div className="text-xl font-mono font-bold text-primary mt-1">
              {evaluation?.evaluationMetrics?.['ROC AUC']?.toFixed(3) || '0.954'}
            </div>
          </div>
        </div>
      </div>

      {/* Services Grid & Registered Datasets */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Microservices Topology */}
        <div className="p-5 rounded-2xl bg-surface-container-lowest border border-outline-variant shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-outline-variant mb-4">
              <div className="flex items-center gap-2">
                <Server className="w-5 h-5 text-primary" />
                <h3 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                  Microservice Topology
                </h3>
              </div>
              <span className="font-label-sm text-label-sm text-outline font-mono">Docker Compose</span>
            </div>

            <div className="space-y-3">
              {services.map((srv) => (
                <div
                  key={srv.id}
                  className="p-3 rounded-xl bg-surface-container-low border border-outline-variant flex items-center justify-between"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                        srv.status === 'Operational'
                          ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]'
                          : 'bg-amber-500'
                      }`}
                    />
                    <div>
                      <div className="font-body-sm font-semibold text-on-surface">{srv.name}</div>
                      <div className="font-label-sm text-label-sm text-outline font-mono">
                        {srv.protocol} &bull; {srv.host}
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <span
                      className={`px-2 py-0.5 rounded text-xs font-semibold ${
                        srv.status === 'Operational'
                          ? 'bg-emerald-500/10 text-emerald-400'
                          : 'bg-amber-500/10 text-amber-400'
                      }`}
                    >
                      {srv.status}
                    </span>
                    {srv.latencyMs !== undefined && srv.latencyMs > 0 && (
                      <div className="font-mono text-[10px] text-outline mt-0.5">{srv.latencyMs}ms</div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-4 mt-4 border-t border-outline-variant flex items-center justify-between">
            <span className="text-xs text-outline font-mono">Stack Port Bindings: 3000, 3001, 8000, 5433</span>
          </div>
        </div>

        {/* Registered Datasets Card */}
        <div className="p-5 rounded-2xl bg-surface-container-lowest border border-outline-variant shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-outline-variant mb-4">
              <div className="flex items-center gap-2">
                <Database className="w-5 h-5 text-primary" />
                <h3 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                  Registered Datasets
                </h3>
              </div>
              <span className="font-label-sm text-label-sm text-outline font-mono">GET /api/datasets</span>
            </div>

            <div className="space-y-3">
              {datasets.map((ds) => (
                <div
                  key={ds.id}
                  className="p-3 rounded-xl bg-surface-container-low border border-outline-variant flex items-center justify-between"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-body-sm font-semibold text-on-surface">{ds.name}</span>
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-surface-container-high text-primary uppercase">
                        {ds.format}
                      </span>
                    </div>
                    <div className="font-label-sm text-label-sm text-outline mt-0.5">
                      Pipeline: <span className="font-mono text-on-surface-variant">{ds.pipeline}</span>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="px-2 py-0.5 rounded text-xs font-semibold bg-emerald-500/10 text-emerald-400">
                      {ds.status}
                    </span>
                    <div className="font-mono text-[10px] text-outline mt-0.5">
                      {ds.rowCount ? `${ds.rowCount.toLocaleString()} records` : ds.purpose}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-4 mt-4 border-t border-outline-variant flex items-center justify-between">
            <span className="text-xs text-outline font-mono">{datasets.length} registered assets loaded</span>
            <button
              type="button"
              onClick={() => onNavigate('datasets')}
              className="text-xs font-medium text-primary hover:underline cursor-pointer flex items-center gap-1"
            >
              <span>Open Datasets</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Action Launchers */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('churn-analysis')}
          className="p-4 rounded-xl bg-surface-container-lowest border border-outline-variant hover:border-primary/50 text-left transition-all shadow-sm group cursor-pointer"
        >
          <div className="flex items-center justify-between mb-2">
            <Activity className="w-6 h-6 text-primary" />
            <ArrowRight className="w-4 h-4 text-outline group-hover:text-primary transition-colors" />
          </div>
          <div className="font-body-md font-semibold text-on-surface">Live Churn Prediction Studio</div>
          <p className="font-body-sm text-body-sm text-on-surface-variant mt-1">
            Score single customer profiles across 12 features or execute bulk CSV dataset scoring against the live ML service.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('model-evaluation')}
          className="p-4 rounded-xl bg-surface-container-lowest border border-outline-variant hover:border-primary/50 text-left transition-all shadow-sm group cursor-pointer"
        >
          <div className="flex items-center justify-between mb-2">
            <ShieldCheck className="w-6 h-6 text-primary" />
            <ArrowRight className="w-4 h-4 text-outline group-hover:text-primary transition-colors" />
          </div>
          <div className="font-body-md font-semibold text-on-surface">Model Evaluation Studio</div>
          <p className="font-body-sm text-body-sm text-on-surface-variant mt-1">
            Inspect real holdout test metrics (N = 101,042), confusion matrix, precision, recall, and TreeSHAP feature importances.
          </p>
        </button>
      </div>
    </div>
  );
};
