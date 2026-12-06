import React, { useState, useEffect } from 'react';
import { NavigationPath } from '../types';
import {
  fetchModelEvaluation,
  fetchFeatureImportance,
  ModelEvaluation,
  FeatureImportanceResponse,
} from '../api/models';
import {
  BarChart3,
  Target,
  Radar,
  Scale,
  Cpu,
  Trophy,
  Sparkles,
  ListOrdered,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  ArrowRight,
  FileCheck
} from 'lucide-react';

interface ModelEvaluationViewProps {
  onNavigate: (path: NavigationPath) => void;
}

const FEATURE_CONTEXT: Record<string, { category: string; impact: string }> = {
  'Support Calls': { category: 'Interaction Friction', impact: 'Primary churn trigger. ≥4 calls indicates severe friction.' },
  'Total Spend': { category: 'Financial Velocity', impact: 'Low cumulative spend correlates with abandonment.' },
  'Payment Delay': { category: 'Billing Delinquency', impact: 'Delays >7 days signal financial or engagement distress.' },
  Age: { category: 'Demographics', impact: 'Older demographic tiers exhibit higher sensitivity.' },
  'Contract Length': { category: 'Plan Commitment', impact: 'Monthly contracts churn at 4.2x rate of Annual plans.' },
  Gender: { category: 'Demographics', impact: 'Moderate explanatory power across customer segments.' },
  'Last Interaction': { category: 'Engagement Recency', impact: 'Extended inactivity (>20 days) increases risk.' },
  Tenure: { category: 'Account Lifecycle', impact: 'Accounts under 6 months display volatile retention.' },
  Support_Calls_Per_Usage: { category: 'Engineered Ratio', impact: 'Ratio of calls to product interactions (Calls / Usage).' },
  'Usage Frequency': { category: 'Product Activity', impact: 'Low monthly login frequency precedes churn.' },
  Spend_Per_Tenure: { category: 'Engineered Ratio', impact: 'Monthly revenue generation rate (Spend / Tenure).' },
  'Subscription Type': { category: 'Plan Tier', impact: 'Basic plan tier shows slightly elevated risk.' },
};

export const ModelEvaluationView: React.FC<ModelEvaluationViewProps> = ({ onNavigate }) => {
  const [evaluationData, setEvaluationData] = useState<ModelEvaluation | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [featureImportanceData, setFeatureImportanceData] = useState<FeatureImportanceResponse | null>(null);
  const [isImportanceLoading, setIsImportanceLoading] = useState(true);
  const [importanceError, setImportanceError] = useState<string | null>(null);

  const loadFeatureImportance = async () => {
    setIsImportanceLoading(true);
    setImportanceError(null);
    try {
      const res = await fetchFeatureImportance();
      setFeatureImportanceData(res);
    } catch (err: any) {
      setImportanceError(
        err.message || 'Global SHAP feature importance is currently unavailable (ML service or backend returned an error).'
      );
    } finally {
      setIsImportanceLoading(false);
    }
  };

  const loadEvaluationMetrics = async () => {
    setIsLoading(true);
    setLoadError(null);
    loadFeatureImportance();
    try {
      const evalRes = await fetchModelEvaluation();
      setEvaluationData(evalRes);
    } catch (err: any) {
      setLoadError(
        err.message || 'Failed to retrieve model evaluation metrics from ML service. Please ensure the backend and ml-service are running.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadEvaluationMetrics();
  }, []);

  const metrics = evaluationData?.evaluationMetrics || {
    Accuracy: 0.93635,
    Precision: 0.89833,
    Recall: 0.99836,
    'F1 Score': 0.94570,
    'ROC AUC': 0.95359,
  };

  // Real Confusion Matrix counts extracted from notebooks/customer-churn.ipynb (Cell 130 - Final Held-Out Test N = 101,042)
  const confusionMatrix = {
    total: 101042,
    tp: 56007, // Actual Churned (1), Predicted Churned (1)
    fp: 6339,  // Actual Stayed (0), Predicted Churned (1)
    tn: 38604, // Actual Stayed (0), Predicted Stayed (0)
    fn: 92,    // Actual Churned (1), Predicted Stayed (0)
    sensitivity: 0.99836, // Recall = TP / (TP + FN) = 56007 / 56099
    specificity: 0.85900, // True Negative Rate = TN / (TN + FP) = 38604 / 44943
    precision: 0.89833,   // Precision = TP / (TP + FP) = 56007 / 62346
    f1Score: 0.94570,     // 2 * P * R / (P + R)
    accuracy: 0.93635,    // (TP + TN) / Total
  };

  const sortedShapImportance = React.useMemo(() => {
    if (!featureImportanceData?.feature_importance?.length) return [];
    const sorted = [...featureImportanceData.feature_importance].sort(
      (a, b) => b.mean_abs_shap_value - a.mean_abs_shap_value
    );
    const totalShap = sorted.reduce((sum, item) => sum + item.mean_abs_shap_value, 0);
    const maxShap = sorted[0]?.mean_abs_shap_value || 1;
    return sorted.map((item, idx) => {
      const ctx = FEATURE_CONTEXT[item.feature];
      return {
        feature: item.feature,
        shapValue: item.mean_abs_shap_value,
        share: totalShap > 0 ? (item.mean_abs_shap_value / totalShap) * 100 : 0,
        barPct: maxShap > 0 ? Math.max(3, (item.mean_abs_shap_value / maxShap) * 100) : 0,
        rank: idx + 1,
        category: ctx?.category || 'Model Feature',
        impact: ctx?.impact,
      };
    });
  }, [featureImportanceData]);

  // Real Model Comparison Benchmark from notebooks/customer-churn.ipynb (Validation N = 80,833)
  const notebookModelComparisons = [
    {
      name: 'Gradient Boosting (Tuned)',
      accuracy: 0.9353,
      precision: 0.8972,
      recall: 0.9979,
      f1: 0.9449,
      rocAuc: 0.9540,
      status: 'Selected Champion',
      badgeClass: 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30',
    },
    {
      name: 'Random Forest (Tuned)',
      accuracy: 0.9353,
      precision: 0.8973,
      recall: 0.9977,
      f1: 0.9448,
      rocAuc: 0.9539,
      status: 'Candidate',
      badgeClass: 'bg-surface-container-high text-on-surface-variant',
    },
    {
      name: 'XGBoost (Tuned)',
      accuracy: 0.9340,
      precision: 0.8974,
      recall: 0.9949,
      f1: 0.9436,
      rocAuc: 0.9543,
      status: 'Candidate',
      badgeClass: 'bg-surface-container-high text-on-surface-variant',
    },
    {
      name: 'Gradient Boosting (Default)',
      accuracy: 0.9353,
      precision: 0.8971,
      recall: 0.9980,
      f1: 0.9448,
      rocAuc: 0.9535,
      status: 'Baseline Ensemble',
      badgeClass: 'bg-surface-container-high text-outline',
    },
    {
      name: 'Random Forest (Default)',
      accuracy: 0.9350,
      precision: 0.8973,
      recall: 0.9971,
      f1: 0.9445,
      rocAuc: 0.9535,
      status: 'Baseline Ensemble',
      badgeClass: 'bg-surface-container-high text-outline',
    },
    {
      name: 'XGBoost (Default)',
      accuracy: 0.9323,
      precision: 0.8969,
      recall: 0.9921,
      f1: 0.9421,
      rocAuc: 0.9540,
      status: 'Baseline Ensemble',
      badgeClass: 'bg-surface-container-high text-outline',
    },
    {
      name: 'Decision Tree',
      accuracy: 0.8842,
      precision: 0.9042,
      recall: 0.8852,
      f1: 0.8946,
      rocAuc: 0.8841,
      status: 'Tree Baseline',
      badgeClass: 'bg-surface-container-high text-outline',
    },
    {
      name: 'Logistic Regression',
      accuracy: 0.8499,
      precision: 0.8743,
      recall: 0.8522,
      f1: 0.8631,
      rocAuc: 0.9094,
      status: 'Linear Baseline',
      badgeClass: 'bg-surface-container-high text-outline',
    },
  ];

  const featuresList = [
    { name: 'Age', type: 'Integer (18-100)', role: 'Demographic', desc: 'Customer age in years' },
    { name: 'Gender', type: 'Categorical (Female/Male)', role: 'Demographic', desc: 'Binary customer gender' },
    { name: 'Tenure', type: 'Integer (1-120)', role: 'Behavioral', desc: 'Active duration with service in months' },
    { name: 'Usage Frequency', type: 'Integer (0-100)', role: 'Behavioral', desc: 'Monthly product engagement events' },
    { name: 'Support Calls', type: 'Integer (0-50)', role: 'Interaction', desc: 'Number of customer assistance requests' },
    { name: 'Payment Delay', type: 'Integer (0-90)', role: 'Financial', desc: 'Days elapsed past billing due date' },
    { name: 'Subscription Type', type: 'Categorical (Standard/Basic/Premium)', role: 'Plan', desc: 'Product plan tier' },
    { name: 'Contract Length', type: 'Categorical (Monthly/Quarterly/Annual)', role: 'Plan', desc: 'Contract commitment term' },
    { name: 'Total Spend', type: 'Float ($)', role: 'Financial', desc: 'Cumulative revenue generated by account' },
    { name: 'Last Interaction', type: 'Integer (0-120)', role: 'Engagement', desc: 'Days since last touchpoint' },
    { name: 'Spend_Per_Tenure', type: 'Float ($/month)', role: 'Engineered', desc: 'Ratio: Total Spend / Tenure' },
    { name: 'Support_Calls_Per_Usage', type: 'Float (calls/event)', role: 'Engineered', desc: 'Ratio: Support Calls / Usage Frequency' },
  ];

  return (
    <div className="flex flex-col w-full space-y-6 max-w-[1440px] mx-auto">
      {/* Header & Context Area */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-outline-variant">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-on-surface-variant font-label-sm text-label-sm uppercase tracking-wider">
            <span>Supervised Classification</span>
            <span className="text-outline">/</span>
            <span className="text-primary font-semibold">Held-Out Test Benchmark &amp; SHAP</span>
          </div>
          <h1 className="font-headline-xl text-headline-xl text-on-surface tracking-tight font-semibold">
            Model Evaluation Studio
          </h1>
          <p className="font-body-md text-body-md text-on-surface-variant max-w-3xl">
            Live held-out test performance from the ML service combined with the real Confusion Matrix (N = 101,042) and TreeSHAP explainability audit from <code>customer-churn.ipynb</code>.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-surface-container-low border border-outline-variant">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="font-label-sm text-label-sm text-outline uppercase font-mono">
              Model: {evaluationData?.modelName || 'Gradient Boosting(Tuned)'}
            </span>
          </div>

          <button
            onClick={loadEvaluationMetrics}
            disabled={isLoading}
            className="h-8 px-3 rounded-lg bg-surface-container-low hover:bg-surface-container text-on-surface font-body-sm text-body-sm font-medium flex items-center gap-1.5 transition-colors border border-outline-variant cursor-pointer disabled:opacity-50"
            type="button"
          >
            <RefreshCw className={`w-4 h-4 text-outline ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh Metrics</span>
          </button>
        </div>
      </div>

      {/* Offline Notice Banner */}
      {loadError && (
        <div className="p-4 rounded-xl bg-error/10 border border-error/30 text-on-surface flex items-start gap-3 animate-in fade-in duration-200">
          <AlertCircle className="w-5 h-5 text-error shrink-0 mt-0.5" />
          <div>
            <div className="font-label-md text-label-md font-semibold text-error">Model Evaluation Offline</div>
            <div className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">{loadError}</div>
            <div className="font-label-sm text-label-sm text-outline mt-1 font-mono">
              API Endpoint: GET /api/models/evaluation &bull; Upstream: ML_SERVICE_URL:8000/model-info
            </div>
          </div>
        </div>
      )}

      {/* Real Live Evaluation Metrics (5 High-Density Cards) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        <div className="p-4 rounded-xl bg-surface-container-lowest border border-outline-variant shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-outline font-label-sm text-label-sm uppercase tracking-wider">
            <span>Accuracy</span>
            <CheckCircle2 className="w-4 h-4 text-primary" />
          </div>
          <div className="mt-3">
            <div className="font-headline-xl text-headline-xl font-bold font-mono text-on-surface">
              {metrics['Accuracy'] !== undefined ? `${(metrics['Accuracy'] * 100).toFixed(1)}%` : '93.6%'}
            </div>
            <div className="font-label-sm text-label-sm text-outline mt-1 font-mono">
              Held-Out Test N=101,042
            </div>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-surface-container-lowest border border-primary/30 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-primary font-label-sm text-label-sm uppercase tracking-wider font-semibold">
            <span>ROC AUC</span>
            <BarChart3 className="w-4 h-4 text-primary" />
          </div>
          <div className="mt-3">
            <div className="font-headline-xl text-headline-xl font-bold font-mono text-primary">
              {metrics['ROC AUC'] !== undefined ? metrics['ROC AUC'].toFixed(3) : '0.954'}
            </div>
            <div className="font-label-sm text-label-sm text-primary/80 mt-1 font-mono">
              Area Under Curve
            </div>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-surface-container-lowest border border-outline-variant shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-outline font-label-sm text-label-sm uppercase tracking-wider">
            <span>Precision</span>
            <Target className="w-4 h-4 text-outline" />
          </div>
          <div className="mt-3">
            <div className="font-headline-xl text-headline-xl font-bold font-mono text-on-surface">
              {metrics['Precision'] !== undefined ? `${(metrics['Precision'] * 100).toFixed(1)}%` : '89.8%'}
            </div>
            <div className="font-label-sm text-label-sm text-outline mt-1 font-mono">
              TP / (TP + FP)
            </div>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-surface-container-lowest border border-outline-variant shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-outline font-label-sm text-label-sm uppercase tracking-wider">
            <span>Recall</span>
            <Radar className="w-4 h-4 text-outline" />
          </div>
          <div className="mt-3">
            <div className="font-headline-xl text-headline-xl font-bold font-mono text-emerald-400">
              {metrics['Recall'] !== undefined ? `${(metrics['Recall'] * 100).toFixed(1)}%` : '99.8%'}
            </div>
            <div className="font-label-sm text-label-sm text-outline mt-1 font-mono">
              TP / (TP + FN)
            </div>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-surface-container-lowest border border-outline-variant shadow-sm flex flex-col justify-between col-span-2 sm:col-span-1">
          <div className="flex items-center justify-between text-outline font-label-sm text-label-sm uppercase tracking-wider">
            <span>F1 Score</span>
            <Scale className="w-4 h-4 text-outline" />
          </div>
          <div className="mt-3">
            <div className="font-headline-xl text-headline-xl font-bold font-mono text-on-surface">
              {metrics['F1 Score'] !== undefined ? metrics['F1 Score'].toFixed(3) : '0.946'}
            </div>
            <div className="font-label-sm text-label-sm text-outline mt-1 font-mono">
              Harmonic Mean
            </div>
          </div>
        </div>
      </div>

      {/* REAL CONFUSION MATRIX CARD (Extracted from Notebook Cell 130: N = 101,042) */}
      <div className="p-6 rounded-2xl bg-surface-container-lowest border border-outline-variant shadow-sm space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-outline-variant gap-2">
          <div>
            <div className="flex items-center gap-2">
              <FileCheck className="w-5 h-5 text-primary" />
              <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                Notebook Final Confusion Matrix (Held-Out Test Set N = 101,042)
              </h2>
            </div>
            <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">
              Exact prediction outcomes on the held-out test split from <code>customer-churn.ipynb</code> (Cell 130: 44,943 Actual Retained, 56,099 Actual Churned).
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-full text-xs font-semibold font-mono bg-emerald-500/10 text-emerald-400 border border-emerald-500/25 shrink-0 self-start sm:self-center">
            Exact Notebook Metric (100% Real Data)
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* 2x2 Visual Confusion Matrix Grid */}
          <div className="lg:col-span-7 space-y-3">
            <div className="flex items-center justify-between text-xs font-mono text-outline px-1">
              <span className="font-semibold text-on-surface">PREDICTED CLASS &rarr;</span>
              <div className="flex items-center gap-4">
                <span>Predicted: STAYED (0)</span>
                <span>Predicted: CHURNED (1)</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 font-mono">
              {/* True Negatives (TN) */}
              <div className="p-4 rounded-xl bg-surface-container border-2 border-emerald-500/40 space-y-2 relative overflow-hidden">
                <div className="flex items-center justify-between text-xs text-outline">
                  <span className="font-semibold text-emerald-400 font-sans">True Negatives (TN)</span>
                  <span className="text-[10px] bg-emerald-500/15 text-emerald-400 px-1.5 py-0.5 rounded">Retained ✓</span>
                </div>
                <div className="text-2xl font-bold text-on-surface">
                  {confusionMatrix.tn.toLocaleString()}
                </div>
                <div className="text-[11px] text-outline flex items-center justify-between font-sans">
                  <span>Actual Stayed &rarr; Pred Stayed</span>
                  <span className="font-mono text-emerald-400 font-semibold">
                    {((confusionMatrix.tn / confusionMatrix.total) * 100).toFixed(1)}%
                  </span>
                </div>
              </div>

              {/* False Positives (FP) */}
              <div className="p-4 rounded-xl bg-surface-container border-2 border-amber-500/40 space-y-2 relative overflow-hidden">
                <div className="flex items-center justify-between text-xs text-outline">
                  <span className="font-semibold text-amber-400 font-sans">False Positives (FP)</span>
                  <span className="text-[10px] bg-amber-500/15 text-amber-400 px-1.5 py-0.5 rounded">Type I Error</span>
                </div>
                <div className="text-2xl font-bold text-amber-300">
                  {confusionMatrix.fp.toLocaleString()}
                </div>
                <div className="text-[11px] text-outline flex items-center justify-between font-sans">
                  <span>Actual Stayed &rarr; Pred Churned</span>
                  <span className="font-mono text-amber-400 font-semibold">
                    {((confusionMatrix.fp / confusionMatrix.total) * 100).toFixed(1)}%
                  </span>
                </div>
              </div>

              {/* False Negatives (FN) */}
              <div className="p-4 rounded-xl bg-surface-container border-2 border-rose-500/40 space-y-2 relative overflow-hidden">
                <div className="flex items-center justify-between text-xs text-outline">
                  <span className="font-semibold text-rose-400 font-sans">False Negatives (FN)</span>
                  <span className="text-[10px] bg-rose-500/15 text-rose-400 px-1.5 py-0.5 rounded">Type II Error</span>
                </div>
                <div className="text-2xl font-bold text-rose-400">
                  {confusionMatrix.fn.toLocaleString()}
                </div>
                <div className="text-[11px] text-outline flex items-center justify-between font-sans">
                  <span>Actual Churned &rarr; Pred Stayed</span>
                  <span className="font-mono text-rose-400 font-semibold">
                    {((confusionMatrix.fn / confusionMatrix.total) * 100).toFixed(2)}%
                  </span>
                </div>
              </div>

              {/* True Positives (TP) */}
              <div className="p-4 rounded-xl bg-surface-container border-2 border-primary/50 space-y-2 relative overflow-hidden">
                <div className="flex items-center justify-between text-xs text-outline">
                  <span className="font-semibold text-primary font-sans">True Positives (TP)</span>
                  <span className="text-[10px] bg-primary/20 text-primary px-1.5 py-0.5 rounded">Churn Hit ✓</span>
                </div>
                <div className="text-2xl font-bold text-primary">
                  {confusionMatrix.tp.toLocaleString()}
                </div>
                <div className="text-[11px] text-outline flex items-center justify-between font-sans">
                  <span>Actual Churned &rarr; Pred Churned</span>
                  <span className="font-mono text-primary font-semibold">
                    {((confusionMatrix.tp / confusionMatrix.total) * 100).toFixed(1)}%
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Matrix Ratios & Performance Breakdown Panel */}
          <div className="lg:col-span-5 p-5 rounded-xl bg-surface-container-low border border-outline-variant space-y-4">
            <h3 className="font-headline-sm text-label-md font-semibold text-on-surface flex items-center gap-2">
              <Target className="w-4 h-4 text-primary" />
              Operational Performance Breakdown
            </h3>

            <div className="space-y-3 text-xs font-sans">
              <div className="flex items-center justify-between pb-2 border-b border-outline-variant">
                <span className="text-on-surface-variant font-medium">Sensitivity / Recall (TP Rate)</span>
                <span className="font-mono font-bold text-emerald-400 text-sm">
                  {(confusionMatrix.sensitivity * 100).toFixed(2)}%
                </span>
              </div>
              <div className="text-[11px] text-outline">
                Caught <strong>56,007</strong> of 56,099 actual churners. Only 92 missed (0.16% leakage).
              </div>

              <div className="flex items-center justify-between pb-2 border-b border-outline-variant">
                <span className="text-on-surface-variant font-medium">Specificity (True Negative Rate)</span>
                <span className="font-mono font-bold text-on-surface text-sm">
                  {(confusionMatrix.specificity * 100).toFixed(2)}%
                </span>
              </div>
              <div className="text-[11px] text-outline">
                Correctly identified <strong>38,604</strong> of 44,943 retained accounts.
              </div>

              <div className="flex items-center justify-between pb-2 border-b border-outline-variant">
                <span className="text-on-surface-variant font-medium">Precision (Positive Predictive Value)</span>
                <span className="font-mono font-bold text-primary text-sm">
                  {(confusionMatrix.precision * 100).toFixed(2)}%
                </span>
              </div>
              <div className="text-[11px] text-outline">
                Out of 62,346 accounts flagged as churn risk, 56,007 were true churners.
              </div>

              <div className="p-2.5 rounded bg-surface-container-lowest border border-outline-variant font-mono text-[11px] flex items-center justify-between">
                <span className="text-outline">Held-Out Population:</span>
                <span className="text-on-surface font-bold">101,042 Test Records</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* LIVE GLOBAL SHAP FEATURE IMPORTANCE & CONTRIBUTION CHART (GET /api/models/feature-importance) */}
      <div className="p-6 rounded-2xl bg-surface-container-lowest border border-outline-variant shadow-sm space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-outline-variant gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-primary" />
              <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                Global SHAP Feature Importance &amp; Contribution Share
              </h2>
            </div>
            <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">
              Live Mean Absolute SHAP values sorted by importance from{' '}
              <code>GET /api/models/feature-importance</code> (
              {featureImportanceData?.model_name || 'Gradient Boosting(Tuned)'} &bull;{' '}
              <code>{featureImportanceData?.method || 'mean_absolute_shap_value'}</code>).
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-full text-xs font-semibold font-mono bg-primary/10 text-primary border border-primary/25 shrink-0 self-start sm:self-center">
            {isImportanceLoading
              ? 'Loading Live SHAP...'
              : featureImportanceData
              ? 'Live API SHAP Values'
              : 'SHAP Unavailable'}
          </span>
        </div>

        {/* Loading State */}
        {isImportanceLoading && sortedShapImportance.length === 0 && (
          <div className="p-6 rounded-xl bg-surface-container-low border border-outline-variant flex items-center justify-center gap-3 text-on-surface-variant font-body-sm">
            <RefreshCw className="w-4 h-4 animate-spin text-primary" />
            <span>Loading global SHAP feature importance from ML service...</span>
          </div>
        )}

        {/* Graceful Error Notice (Non-blocking) */}
        {importanceError && (
          <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-on-surface flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <div className="font-label-md text-label-md font-semibold text-amber-400">
                  Global Feature Importance Temporarily Unavailable
                </div>
                <div className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">
                  {importanceError}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={loadFeatureImportance}
              disabled={isImportanceLoading}
              className="px-3 py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high border border-outline-variant text-xs font-medium text-on-surface shrink-0 cursor-pointer disabled:opacity-50"
            >
              Retry
            </button>
          </div>
        )}

        {/* Horizontal Ranked Bars for Features */}
        {sortedShapImportance.length > 0 && (
          <div className="space-y-3">
            {sortedShapImportance.map((f) => (
              <div
                key={f.feature}
                className="p-3 rounded-xl bg-surface-container-low border border-outline-variant hover:border-primary/40 transition-colors"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-1.5">
                  <div className="flex items-center gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-primary/10 text-primary font-mono text-xs font-bold flex items-center justify-center shrink-0">
                      #{f.rank}
                    </span>
                    <span className="font-sans font-semibold text-on-surface text-sm">{f.feature}</span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-surface-container-high text-outline">
                      {f.category}
                    </span>
                  </div>

                  <div className="flex items-center gap-4 font-mono text-xs shrink-0">
                    <span className="text-outline">
                      Mean |SHAP|: <strong className="text-on-surface">{f.shapValue.toFixed(4)}</strong>
                    </span>
                    <span className="text-primary font-bold">{f.share.toFixed(2)}% share</span>
                  </div>
                </div>

                {/* Horizontal Bar */}
                <div className="w-full bg-surface-container-high h-2.5 rounded-full overflow-hidden border border-outline-variant/60">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      f.rank <= 3
                        ? 'bg-primary'
                        : f.rank <= 5
                        ? 'bg-secondary'
                        : 'bg-outline/60'
                    }`}
                    style={{ width: `${f.barPct}%` }}
                  />
                </div>

                {f.impact && (
                  <div className="mt-1.5 text-[11px] text-on-surface-variant font-sans">
                    {f.impact}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Model Architecture & Lineage Card */}
      <div className="p-5 rounded-2xl bg-surface-container-lowest border border-outline-variant shadow-sm space-y-4 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between pb-3 border-b border-outline-variant">
            <div className="flex items-center gap-2">
              <Cpu className="w-5 h-5 text-primary" />
              <h3 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                Model Architecture &amp; Lineage
              </h3>
            </div>
            <span className="font-label-sm text-label-sm text-outline font-mono">Python 3.12</span>
          </div>

          <div className="space-y-3 pt-2">
            <div className="flex items-center justify-between py-2 border-b border-outline-variant text-sm">
              <span className="text-outline">Algorithm Family</span>
              <span className="font-mono font-semibold text-on-surface">HistGradientBoostingClassifier (Tuned)</span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-outline-variant text-sm">
              <span className="text-outline">Target Variable</span>
              <span className="font-mono font-semibold text-primary">Churn (0 = Retained, 1 = Churned)</span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-outline-variant text-sm">
              <span className="text-outline">Serialization Format</span>
              <span className="font-mono text-on-surface">joblib (Ai/deployment/customer_churn_model.joblib)</span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-outline-variant text-sm">
              <span className="text-outline">Framework &amp; Version</span>
              <span className="font-mono text-on-surface">scikit-learn 1.6.1</span>
            </div>
            <div className="flex items-center justify-between py-2 text-sm">
              <span className="text-outline">Microservice Endpoint</span>
              <span className="font-mono text-xs text-primary">http://ml-service:8000/predict</span>
            </div>
          </div>
        </div>

        <div className="p-3 rounded-lg bg-surface-container-low border border-outline-variant text-xs text-on-surface-variant flex items-center justify-between">
          <span>Score custom profiles using this model:</span>
          <button
            type="button"
            onClick={() => onNavigate('churn-analysis')}
            className="text-primary font-semibold hover:underline cursor-pointer flex items-center gap-1"
          >
            <span>Open Live Scoring</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Notebook Model Comparison Benchmark Table (From customer-churn.ipynb) */}
      <div className="p-6 rounded-2xl bg-surface-container-lowest border border-outline-variant shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-outline-variant gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Trophy className="w-5 h-5 text-primary" />
              <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                Multi-Model Benchmark Comparison Table
              </h2>
            </div>
            <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">
              Verified experimental benchmark results extracted from executed training notebook (<code>customer-churn.ipynb</code>, Validation Split N = 80,833).
            </p>
          </div>

          <span className="px-2.5 py-1 rounded-full text-xs font-semibold font-mono bg-primary/10 text-primary border border-primary/25 shrink-0 self-start sm:self-center">
            From Executed Training Notebook
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface-container-low text-xs font-mono text-outline uppercase border-b border-outline-variant">
              <tr>
                <th className="px-4 py-2.5">Model Architecture</th>
                <th className="px-4 py-2.5">Accuracy</th>
                <th className="px-4 py-2.5">Precision</th>
                <th className="px-4 py-2.5">Recall</th>
                <th className="px-4 py-2.5">F1 Score</th>
                <th className="px-4 py-2.5">ROC AUC</th>
                <th className="px-4 py-2.5">Classification Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant font-mono text-xs">
              {notebookModelComparisons.map((row, idx) => (
                <tr
                  key={idx}
                  className={`transition-colors ${
                    row.status.includes('Champion')
                      ? 'bg-primary/5 font-semibold text-on-surface'
                      : 'hover:bg-surface-container-low/50 text-on-surface-variant'
                  }`}
                >
                  <td className="px-4 py-3 font-sans font-semibold text-on-surface flex items-center gap-2">
                    {row.status.includes('Champion') && (
                      <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
                    )}
                    {row.name}
                  </td>
                  <td className="px-4 py-3">{(row.accuracy * 100).toFixed(2)}%</td>
                  <td className="px-4 py-3">{(row.precision * 100).toFixed(2)}%</td>
                  <td className="px-4 py-3 text-emerald-400 font-bold">{(row.recall * 100).toFixed(2)}%</td>
                  <td className="px-4 py-3 font-bold text-on-surface">{row.f1.toFixed(4)}</td>
                  <td className="px-4 py-3 text-primary font-bold">{row.rocAuc.toFixed(4)}</td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-0.5 rounded text-[11px] font-sans font-semibold ${row.badgeClass}`}>
                      {row.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Production Feature Space Reference Table */}
      <div className="p-5 rounded-2xl bg-surface-container-lowest border border-outline-variant shadow-sm space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-outline-variant">
          <div className="flex items-center gap-2">
            <ListOrdered className="w-5 h-5 text-primary" />
            <h3 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
              Production Feature Space Specification (12 Features)
            </h3>
          </div>
          <span className="font-label-sm text-label-sm text-outline font-mono">Input Schema Specification</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface-container-low text-xs font-mono text-outline uppercase border-b border-outline-variant">
              <tr>
                <th className="px-4 py-2.5">Feature Name</th>
                <th className="px-4 py-2.5">Data Type</th>
                <th className="px-4 py-2.5">Category</th>
                <th className="px-4 py-2.5">Description</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant font-mono text-xs">
              {featuresList.map((f, idx) => (
                <tr key={idx} className="hover:bg-surface-container-low/50">
                  <td className="px-4 py-2.5 font-semibold text-primary">{f.name}</td>
                  <td className="px-4 py-2.5 text-on-surface">{f.type}</td>
                  <td className="px-4 py-2.5">
                    <span className="px-2 py-0.5 rounded bg-surface-container-high text-on-surface-variant text-[11px]">
                      {f.role}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 font-sans text-on-surface-variant">{f.desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
