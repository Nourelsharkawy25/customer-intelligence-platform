import React, { useState, useRef } from 'react';
import { NavigationPath } from '../types';
import {
  predictChurn,
  predictChurnBatch,
  CustomerPredictionInput,
  ChurnPredictionResult,
  BatchPredictionResult,
} from '../api/churn';
import {
  Sliders,
  Upload,
  FileText,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Brain,
  X,
  Zap,
  TrendingUp,
  UserCheck,
  UserX,
  Play,
  ArrowRight,
  FileSpreadsheet,
  Download
} from 'lucide-react';

interface ChurnAnalysisViewProps {
  onNavigate: (path: NavigationPath) => void;
}

interface ParsedCsvRecord extends CustomerPredictionInput {
  id: number;
  isValid: boolean;
  validationError?: string;
}

export const ChurnAnalysisView: React.FC<ChurnAnalysisViewProps> = () => {
  const [activeTab, setActiveTab] = useState<'single' | 'batch'>('single');

  // Single Customer Scoring State
  const [scoringInput, setScoringInput] = useState<CustomerPredictionInput>({
    Age: 42,
    Gender: 'Female',
    Tenure: 18,
    'Usage Frequency': 14,
    'Support Calls': 3,
    'Payment Delay': 5,
    'Subscription Type': 'Standard',
    'Contract Length': 'Monthly',
    'Total Spend': 620,
    'Last Interaction': 12,
    Spend_Per_Tenure: 34.44,
    Support_Calls_Per_Usage: 0.21,
  });
  const [isScoring, setIsScoring] = useState(false);
  const [scoringResult, setScoringResult] = useState<ChurnPredictionResult | null>(null);
  const [scoringError, setScoringError] = useState<string | null>(null);

  // Batch CSV Upload State
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [parsedRecords, setParsedRecords] = useState<ParsedCsvRecord[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);
  const [isRunningBatch, setIsRunningBatch] = useState(false);
  const [batchResult, setBatchResult] = useState<BatchPredictionResult | null>(null);
  const [batchError, setBatchError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Single Customer Form Handlers
  const handleInputChange = (field: keyof CustomerPredictionInput, value: string | number) => {
    setScoringInput((prev) => {
      const updated = { ...prev, [field]: value };
      const spend = typeof updated['Total Spend'] === 'number' ? updated['Total Spend'] : Number(updated['Total Spend']) || 0;
      const tenure = typeof updated.Tenure === 'number' ? updated.Tenure : Number(updated.Tenure) || 1;
      const calls = typeof updated['Support Calls'] === 'number' ? updated['Support Calls'] : Number(updated['Support Calls']) || 0;
      const usage = typeof updated['Usage Frequency'] === 'number' ? updated['Usage Frequency'] : Number(updated['Usage Frequency']) || 1;
      updated.Spend_Per_Tenure = Number((spend / Math.max(1, tenure)).toFixed(2));
      updated.Support_Calls_Per_Usage = Number((calls / Math.max(1, usage)).toFixed(2));
      return updated;
    });
  };

  const handleScoreCustomer = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setIsScoring(true);
    setScoringError(null);
    try {
      const payload: CustomerPredictionInput = {
        Age: Number(scoringInput.Age),
        Gender: scoringInput.Gender,
        Tenure: Number(scoringInput.Tenure),
        'Usage Frequency': Number(scoringInput['Usage Frequency']),
        'Support Calls': Number(scoringInput['Support Calls']),
        'Payment Delay': Number(scoringInput['Payment Delay']),
        'Subscription Type': scoringInput['Subscription Type'],
        'Contract Length': scoringInput['Contract Length'],
        'Total Spend': Number(scoringInput['Total Spend']),
        'Last Interaction': Number(scoringInput['Last Interaction']),
        Spend_Per_Tenure: scoringInput.Spend_Per_Tenure ?? Number((Number(scoringInput['Total Spend']) / Math.max(1, Number(scoringInput.Tenure))).toFixed(2)),
        Support_Calls_Per_Usage: scoringInput.Support_Calls_Per_Usage ?? Number((Number(scoringInput['Support Calls']) / Math.max(1, Number(scoringInput['Usage Frequency']))).toFixed(2)),
      };
      const result = await predictChurn(payload);
      setScoringResult(result);
    } catch (err: any) {
      setScoringError(
        err.message || 'Failed to predict churn. Ensure ml-service container is running on port 8000 and backend is reachable.'
      );
    } finally {
      setIsScoring(false);
    }
  };

  // CSV Parsing Engine
  const parseCSVContent = (text: string) => {
    const lines = text.split(/\r\n|\n/).filter((line) => line.trim() !== '');
    if (lines.length < 2) {
      setParseError('CSV file must contain a header row and at least one data row.');
      return;
    }

    const headers = lines[0].split(',').map((h) => h.trim().replace(/^["']|["']$/g, ''));
    const records: ParsedCsvRecord[] = [];

    for (let i = 1; i < lines.length; i++) {
      const row = lines[i].split(',').map((cell) => cell.trim().replace(/^["']|["']$/g, ''));
      if (row.length < headers.length) continue;

      const rowObj: Record<string, any> = {};
      headers.forEach((header, index) => {
        rowObj[header] = row[index];
      });

      // Parse feature fields with fallback/defaults
      const age = Number(rowObj['Age'] ?? rowObj['age'] ?? 40);
      const gender = rowObj['Gender'] ?? rowObj['gender'] ?? 'Female';
      const tenure = Number(rowObj['Tenure'] ?? rowObj['tenure'] ?? 12);
      const usageFreq = Number(rowObj['Usage Frequency'] ?? rowObj['usage_frequency'] ?? rowObj['UsageFrequency'] ?? 15);
      const supportCalls = Number(rowObj['Support Calls'] ?? rowObj['support_calls'] ?? rowObj['SupportCalls'] ?? 2);
      const paymentDelay = Number(rowObj['Payment Delay'] ?? rowObj['payment_delay'] ?? rowObj['PaymentDelay'] ?? 0);
      const subType = rowObj['Subscription Type'] ?? rowObj['subscription_type'] ?? rowObj['SubscriptionType'] ?? 'Standard';
      const contract = rowObj['Contract Length'] ?? rowObj['contract_length'] ?? rowObj['ContractLength'] ?? 'Monthly';
      const spend = Number(rowObj['Total Spend'] ?? rowObj['total_spend'] ?? rowObj['TotalSpend'] ?? 500);
      const lastInteract = Number(rowObj['Last Interaction'] ?? rowObj['last_interaction'] ?? rowObj['LastInteraction'] ?? 10);

      const isValid =
        !isNaN(age) &&
        !isNaN(tenure) &&
        !isNaN(spend) &&
        ['Female', 'Male'].includes(gender) &&
        ['Monthly', 'Quarterly', 'Annual'].includes(contract);

      records.push({
        id: i,
        Age: age,
        Gender: gender,
        Tenure: tenure,
        'Usage Frequency': usageFreq,
        'Support Calls': supportCalls,
        'Payment Delay': paymentDelay,
        'Subscription Type': subType,
        'Contract Length': contract,
        'Total Spend': spend,
        'Last Interaction': lastInteract,
        Spend_Per_Tenure: Number((spend / Math.max(1, tenure)).toFixed(2)),
        Support_Calls_Per_Usage: Number((supportCalls / Math.max(1, usageFreq)).toFixed(2)),
        isValid,
        validationError: isValid ? undefined : 'Invalid field types or out-of-range values',
      });
    }

    if (records.length === 0) {
      setParseError('No valid data rows found in the CSV file.');
      return;
    }

    setParsedRecords(records);
    setParseError(null);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setCsvFile(file);
    setBatchResult(null);
    setBatchError(null);

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      parseCSVContent(text);
    };
    reader.readAsText(file);
  };

  const handleRunBatchFromCsv = async () => {
    if (parsedRecords.length === 0) return;
    setIsRunningBatch(true);
    setBatchError(null);

    try {
      const payload: CustomerPredictionInput[] = parsedRecords.map((r) => ({
        Age: r.Age,
        Gender: r.Gender,
        Tenure: r.Tenure,
        'Usage Frequency': r['Usage Frequency'],
        'Support Calls': r['Support Calls'],
        'Payment Delay': r['Payment Delay'],
        'Subscription Type': r['Subscription Type'],
        'Contract Length': r['Contract Length'],
        'Total Spend': r['Total Spend'],
        'Last Interaction': r['Last Interaction'],
        Spend_Per_Tenure: r.Spend_Per_Tenure,
        Support_Calls_Per_Usage: r.Support_Calls_Per_Usage,
      }));

      const result = await predictChurnBatch(payload);
      setBatchResult(result);
    } catch (err: any) {
      setBatchError(err.message || 'Batch prediction failed. Ensure backend and ml-service are operational.');
    } finally {
      setIsRunningBatch(false);
    }
  };

  const handleExportResultsCsv = () => {
    if (!batchResult || !batchResult.predictions) return;

    let csvContent =
      'Customer_ID,Age,Gender,Tenure,Contract_Length,Support_Calls,Payment_Delay,Total_Spend,Churn_Probability,Prediction_Label,Risk_Classification,Recommended_Action\n';

    batchResult.predictions.forEach((p, idx) => {
      const orig = parsedRecords[idx] || {};
      const probPct = (p.churn_probability * 100).toFixed(1);
      const label = p.prediction === 1 ? 'Churned' : 'Retained';
      const risk = p.churn_probability >= 0.65 ? 'High Risk' : p.churn_probability >= 0.35 ? 'Medium Risk' : 'Low Risk';
      const action =
        p.churn_probability >= 0.65
          ? 'Trigger Immediate VIP Retention Outreach & Retention Discount'
          : p.churn_probability >= 0.35
          ? 'Schedule Proactive Support Call & Annual Upgrade Offer'
          : 'Low Risk - Standard Product Nurture Campaign';

      csvContent += `${idx + 1},${orig.Age || 40},${orig.Gender || 'Female'},${orig.Tenure || 12},${orig['Contract Length'] || 'Monthly'},${orig['Support Calls'] || 0},${orig['Payment Delay'] || 0},${orig['Total Spend'] || 500},${probPct}%,${label},${risk},"${action}"\n`;
    });

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `churn_prediction_results_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="max-w-[1440px] mx-auto w-full space-y-6">
      {/* Header Section */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between pb-4 border-b border-outline-variant gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="font-label-sm text-label-sm uppercase tracking-widest text-primary font-semibold px-2 py-0.5 rounded bg-surface-container-high border border-primary/20">
              Supervised Inference
            </span>
            <span className="font-label-sm text-label-sm text-outline font-mono">12-Feature Kaggle Churn Model</span>
          </div>
          <h1 className="font-headline-lg text-headline-lg text-on-surface tracking-tight font-semibold">
            Churn Analysis &amp; Scoring Studio
          </h1>
          <p className="font-body-md text-body-md text-on-surface-variant max-w-2xl">
            Score single customer profiles or upload custom CSV datasets for high-throughput batch prediction against the live Python 3.12 Gradient Boosting ML microservice.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-surface-container-low border border-outline-variant">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="font-label-sm text-label-sm text-outline uppercase">Active:</span>
            <span className="font-label-md text-label-md text-on-surface font-semibold font-mono">
              Gradient Boosting (Tuned)
            </span>
          </div>
        </div>
      </div>

      {/* Top Tab Switcher: Single Profile vs Batch CSV */}
      <div className="flex items-center gap-2 border-b border-outline-variant pb-2">
        <button
          type="button"
          onClick={() => setActiveTab('single')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-lg font-body-sm text-body-sm font-semibold transition-all cursor-pointer ${
            activeTab === 'single'
              ? 'bg-primary text-on-primary shadow-sm'
              : 'bg-surface-container-low hover:bg-surface-container text-on-surface-variant'
          }`}
        >
          <Sliders className="w-4 h-4" />
          <span>Single Customer Scoring</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('batch')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-lg font-body-sm text-body-sm font-semibold transition-all cursor-pointer ${
            activeTab === 'batch'
              ? 'bg-primary text-on-primary shadow-sm'
              : 'bg-surface-container-low hover:bg-surface-container text-on-surface-variant'
          }`}
        >
          <FileSpreadsheet className="w-4 h-4" />
          <span>Batch CSV Customer Upload</span>
        </button>
      </div>

      {/* TAB 1: SINGLE CUSTOMER SCORING */}
      {activeTab === 'single' && (
        <div className="p-6 rounded-2xl bg-surface-container-lowest border border-outline-variant shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-outline-variant">
            <div className="flex items-center gap-2">
              <Sliders className="w-5 h-5 text-primary" />
              <div>
                <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                  Customer Profile Features (12 Feature Input)
                </h2>
                <p className="font-body-sm text-body-sm text-on-surface-variant">
                  Direct inputs into the scikit-learn Gradient Boosting pipeline.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="font-label-sm text-label-sm text-outline">Load Presets:</span>
              <button
                type="button"
                onClick={() => {
                  setScoringInput({
                    Age: 56,
                    Gender: 'Female',
                    Tenure: 4,
                    'Usage Frequency': 6,
                    'Support Calls': 6,
                    'Payment Delay': 18,
                    'Subscription Type': 'Basic',
                    'Contract Length': 'Monthly',
                    'Total Spend': 248,
                    'Last Interaction': 28,
                    Spend_Per_Tenure: 62.0,
                    Support_Calls_Per_Usage: 1.0,
                  });
                  setScoringResult(null);
                  setScoringError(null);
                }}
                className="px-2.5 py-1 text-label-sm font-label-sm rounded bg-surface-container hover:bg-surface-container-high text-on-surface border border-outline-variant transition-colors cursor-pointer"
              >
                Preset: High Risk
              </button>
              <button
                type="button"
                onClick={() => {
                  setScoringInput({
                    Age: 34,
                    Gender: 'Male',
                    Tenure: 38,
                    'Usage Frequency': 24,
                    'Support Calls': 1,
                    'Payment Delay': 0,
                    'Subscription Type': 'Premium',
                    'Contract Length': 'Annual',
                    'Total Spend': 1850,
                    'Last Interaction': 4,
                    Spend_Per_Tenure: 48.68,
                    Support_Calls_Per_Usage: 0.04,
                  });
                  setScoringResult(null);
                  setScoringError(null);
                }}
                className="px-2.5 py-1 text-label-sm font-label-sm rounded bg-surface-container hover:bg-surface-container-high text-on-surface border border-outline-variant transition-colors cursor-pointer"
              >
                Preset: Low Risk
              </button>
            </div>
          </div>

          {/* 12-Feature Grid Form */}
          <form onSubmit={handleScoreCustomer} className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
              <div>
                <label className="block font-label-sm text-label-sm text-on-surface-variant mb-1 font-medium">Age</label>
                <input
                  type="number"
                  min="18"
                  max="100"
                  value={scoringInput.Age}
                  onChange={(e) => handleInputChange('Age', Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-surface-container-low border border-outline-variant text-on-surface font-mono text-body-sm focus:outline-none focus:border-primary"
                  required
                />
              </div>

              <div>
                <label className="block font-label-sm text-label-sm text-on-surface-variant mb-1 font-medium">Gender</label>
                <select
                  value={scoringInput.Gender}
                  onChange={(e) => handleInputChange('Gender', e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-surface-container-low border border-outline-variant text-on-surface text-body-sm focus:outline-none focus:border-primary cursor-pointer"
                >
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                </select>
              </div>

              <div>
                <label className="block font-label-sm text-label-sm text-on-surface-variant mb-1 font-medium">Tenure (Months)</label>
                <input
                  type="number"
                  min="1"
                  max="120"
                  value={scoringInput.Tenure}
                  onChange={(e) => handleInputChange('Tenure', Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-surface-container-low border border-outline-variant text-on-surface font-mono text-body-sm focus:outline-none focus:border-primary"
                  required
                />
              </div>

              <div>
                <label className="block font-label-sm text-label-sm text-on-surface-variant mb-1 font-medium">Usage Frequency</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={scoringInput['Usage Frequency']}
                  onChange={(e) => handleInputChange('Usage Frequency', Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-surface-container-low border border-outline-variant text-on-surface font-mono text-body-sm focus:outline-none focus:border-primary"
                  required
                />
              </div>

              <div>
                <label className="block font-label-sm text-label-sm text-on-surface-variant mb-1 font-medium">Support Calls</label>
                <input
                  type="number"
                  min="0"
                  max="50"
                  value={scoringInput['Support Calls']}
                  onChange={(e) => handleInputChange('Support Calls', Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-surface-container-low border border-outline-variant text-on-surface font-mono text-body-sm focus:outline-none focus:border-primary"
                  required
                />
              </div>

              <div>
                <label className="block font-label-sm text-label-sm text-on-surface-variant mb-1 font-medium">Payment Delay (Days)</label>
                <input
                  type="number"
                  min="0"
                  max="90"
                  value={scoringInput['Payment Delay']}
                  onChange={(e) => handleInputChange('Payment Delay', Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-surface-container-low border border-outline-variant text-on-surface font-mono text-body-sm focus:outline-none focus:border-primary"
                  required
                />
              </div>

              <div>
                <label className="block font-label-sm text-label-sm text-on-surface-variant mb-1 font-medium">Subscription Type</label>
                <select
                  value={scoringInput['Subscription Type']}
                  onChange={(e) => handleInputChange('Subscription Type', e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-surface-container-low border border-outline-variant text-on-surface text-body-sm focus:outline-none focus:border-primary cursor-pointer"
                >
                  <option value="Standard">Standard</option>
                  <option value="Basic">Basic</option>
                  <option value="Premium">Premium</option>
                </select>
              </div>

              <div>
                <label className="block font-label-sm text-label-sm text-on-surface-variant mb-1 font-medium">Contract Length</label>
                <select
                  value={scoringInput['Contract Length']}
                  onChange={(e) => handleInputChange('Contract Length', e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-surface-container-low border border-outline-variant text-on-surface text-body-sm focus:outline-none focus:border-primary cursor-pointer"
                >
                  <option value="Monthly">Monthly</option>
                  <option value="Quarterly">Quarterly</option>
                  <option value="Annual">Annual</option>
                </select>
              </div>

              <div>
                <label className="block font-label-sm text-label-sm text-on-surface-variant mb-1 font-medium">Total Spend ($)</label>
                <input
                  type="number"
                  min="0"
                  max="100000"
                  value={scoringInput['Total Spend']}
                  onChange={(e) => handleInputChange('Total Spend', Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-surface-container-low border border-outline-variant text-on-surface font-mono text-body-sm focus:outline-none focus:border-primary"
                  required
                />
              </div>

              <div>
                <label className="block font-label-sm text-label-sm text-on-surface-variant mb-1 font-medium">Last Interaction (Days)</label>
                <input
                  type="number"
                  min="0"
                  max="120"
                  value={scoringInput['Last Interaction']}
                  onChange={(e) => handleInputChange('Last Interaction', Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-surface-container-low border border-outline-variant text-on-surface font-mono text-body-sm focus:outline-none focus:border-primary"
                  required
                />
              </div>

              <div>
                <label className="block font-label-sm text-label-sm text-on-surface-variant mb-1 font-medium">Spend / Tenure</label>
                <input
                  type="number"
                  step="0.01"
                  value={scoringInput.Spend_Per_Tenure ?? ''}
                  onChange={(e) => handleInputChange('Spend_Per_Tenure', Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-surface-container-low border border-outline-variant text-on-surface font-mono text-body-sm focus:outline-none focus:border-primary"
                />
              </div>

              <div>
                <label className="block font-label-sm text-label-sm text-on-surface-variant mb-1 font-medium">Calls / Usage</label>
                <input
                  type="number"
                  step="0.01"
                  value={scoringInput.Support_Calls_Per_Usage ?? ''}
                  onChange={(e) => handleInputChange('Support_Calls_Per_Usage', Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-surface-container-low border border-outline-variant text-on-surface font-mono text-body-sm focus:outline-none focus:border-primary"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3">
              <span className="font-label-sm text-label-sm text-outline font-mono">
                Upstream API: POST /api/churn/predict &bull; ML_SERVICE_URL:8000
              </span>
              <button
                type="submit"
                disabled={isScoring}
                className="flex items-center gap-2 px-6 py-2.5 rounded-lg bg-primary hover:bg-primary/90 text-on-primary font-body-sm text-body-sm font-semibold transition-all shadow-sm active:scale-[0.98] cursor-pointer disabled:opacity-50"
              >
                <Brain className={`w-4 h-4 ${isScoring ? 'animate-spin' : ''}`} />
                <span>{isScoring ? 'Computing Live Risk...' : 'Score Customer Now'}</span>
              </button>
            </div>
          </form>

          {/* Scoring Error Alert */}
          {scoringError && (
            <div className="p-4 rounded-lg bg-error/10 border border-error/30 text-on-surface flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-error shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-label-md text-label-md font-semibold text-error">Live Scoring Unavailable</div>
                <div className="font-body-sm text-body-sm text-on-surface-variant">{scoringError}</div>
              </div>
            </div>
          )}

          {/* Live Scoring Result Output Card */}
          {scoringResult && (
            <div className="p-5 rounded-xl bg-surface-container-low border border-primary/30 space-y-4 animate-in fade-in duration-200">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-outline-variant">
                <div className="flex items-center gap-3">
                  <span
                    className={`w-4 h-4 rounded-full ${
                      scoringResult.prediction === 1 ? 'bg-rose-500' : 'bg-emerald-500'
                    }`}
                  />
                  <div>
                    <div className="font-headline-sm text-headline-sm font-bold text-on-surface">
                      Prediction Result:{' '}
                      <span
                        className={scoringResult.prediction === 1 ? 'text-rose-400' : 'text-emerald-400'}
                      >
                        {scoringResult.prediction === 1 ? 'CHURNED (Class 1)' : 'RETAINED (Class 0)'}
                      </span>
                    </div>
                    <div className="font-label-sm text-label-sm text-outline font-mono">
                      Model: Gradient Boosting (Tuned) &bull; {scoringResult.message}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={`px-3 py-1 rounded-full font-label-sm text-label-sm font-semibold uppercase ${
                      scoringResult.churn_probability >= 0.65
                        ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                        : scoringResult.churn_probability >= 0.35
                        ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                        : 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                    }`}
                  >
                    {scoringResult.churn_probability >= 0.65 ? 'High Risk' : scoringResult.churn_probability >= 0.35 ? 'Medium Risk' : 'Low Risk'}
                  </span>
                </div>
              </div>

              {/* Probability Progress Bar */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between font-label-sm text-label-sm">
                  <span className="text-on-surface-variant">Predicted Churn Probability:</span>
                  <span className="font-mono font-bold text-base text-on-surface">
                    {(scoringResult.churn_probability * 100).toFixed(1)}%
                  </span>
                </div>
                <div className="w-full bg-surface-container-high h-3 rounded-full overflow-hidden border border-outline-variant">
                  <div
                    className={`h-full transition-all duration-500 rounded-full ${
                      scoringResult.churn_probability >= 0.65
                        ? 'bg-rose-500'
                        : scoringResult.churn_probability >= 0.35
                        ? 'bg-amber-500'
                        : 'bg-emerald-500'
                    }`}
                    style={{ width: `${Math.max(2, Math.min(100, scoringResult.churn_probability * 100))}%` }}
                  />
                </div>
                <div className="flex justify-between text-[10px] font-mono text-outline">
                  <span>0.0% (Retained)</span>
                  <span>Threshold: 50.0%</span>
                  <span>100.0% (Churned)</span>
                </div>
              </div>

              {/* Profile Input Echo */}
              <div className="pt-2 text-xs font-mono text-outline flex flex-wrap gap-x-4 gap-y-1">
                <span>Age: {scoringInput.Age}</span>
                <span>Gender: {scoringInput.Gender}</span>
                <span>Tenure: {scoringInput.Tenure}m</span>
                <span>Usage: {scoringInput['Usage Frequency']}</span>
                <span>Calls: {scoringInput['Support Calls']}</span>
                <span>Contract: {scoringInput['Contract Length']}</span>
                <span>Spend: ${scoringInput['Total Spend']}</span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: BATCH CSV CUSTOMER UPLOAD */}
      {activeTab === 'batch' && (
        <div className="space-y-6">
          <div className="p-6 rounded-2xl bg-surface-container-lowest border border-outline-variant shadow-sm space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-outline-variant">
              <div>
                <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold flex items-center gap-2">
                  <Upload className="w-5 h-5 text-primary" />
                  Batch Customer CSV File Scoring
                </h2>
                <p className="font-body-sm text-body-sm text-on-surface-variant">
                  Upload a <code>.csv</code> file containing customer profiles to run multi-row ML inference in a single API call.
                </p>
              </div>
            </div>

            {/* Drag & Drop File Upload Dropzone */}
            <div className="space-y-4">
              <input
                type="file"
                ref={fileInputRef}
                accept=".csv"
                onChange={handleFileUpload}
                className="hidden"
              />

              <div
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-outline-variant hover:border-primary/50 bg-surface-container-low rounded-xl p-8 flex flex-col items-center justify-center text-center cursor-pointer transition-colors group"
              >
                <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center text-primary group-hover:scale-110 transition-transform mb-3">
                  <Upload className="w-6 h-6" />
                </div>
                <div className="font-headline-sm text-body-md font-semibold text-on-surface">
                  {csvFile ? csvFile.name : 'Click or Drag CSV File Here'}
                </div>
                <div className="font-body-sm text-xs text-outline mt-1">
                  Supports standard CSV with features: Age, Gender, Tenure, Usage Frequency, Support Calls, Payment Delay, Subscription Type, Contract Length, Total Spend, Last Interaction
                </div>
              </div>

              {parseError && (
                <div className="p-4 rounded-lg bg-error/10 border border-error/30 text-error flex items-start gap-3">
                  <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-sm">CSV Parsing Error</div>
                    <div className="text-xs text-on-surface-variant mt-0.5">{parseError}</div>
                  </div>
                </div>
              )}

              {/* Parsed CSV Preview Table */}
              {parsedRecords.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="font-label-md text-label-md text-on-surface font-semibold flex items-center gap-2">
                      <FileText className="w-4 h-4 text-primary" />
                      Parsed Preview: {parsedRecords.length} Customer Profiles Loaded
                    </div>
                    <button
                      type="button"
                      onClick={handleRunBatchFromCsv}
                      disabled={isRunningBatch}
                      className="flex items-center gap-2 px-5 py-2 rounded-lg bg-primary hover:bg-primary/90 text-on-primary font-body-sm text-body-sm font-semibold transition-all shadow-sm cursor-pointer disabled:opacity-50"
                    >
                      <Zap className={`w-4 h-4 ${isRunningBatch ? 'animate-spin' : ''}`} />
                      <span>{isRunningBatch ? 'Scoring Batch...' : `Run Batch Prediction (${parsedRecords.length} Records)`}</span>
                    </button>
                  </div>

                  <div className="overflow-x-auto border border-outline-variant rounded-lg max-h-60">
                    <table className="w-full text-left text-xs font-mono">
                      <thead className="bg-surface-container-low text-outline uppercase sticky top-0 border-b border-outline-variant">
                        <tr>
                          <th className="px-3 py-2">Row #</th>
                          <th className="px-3 py-2">Age</th>
                          <th className="px-3 py-2">Gender</th>
                          <th className="px-3 py-2">Tenure</th>
                          <th className="px-3 py-2">Contract</th>
                          <th className="px-3 py-2">Calls</th>
                          <th className="px-3 py-2">Delay</th>
                          <th className="px-3 py-2">Spend</th>
                          <th className="px-3 py-2">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-outline-variant">
                        {parsedRecords.slice(0, 10).map((r) => (
                          <tr key={r.id} className="hover:bg-surface-container-low/50">
                            <td className="px-3 py-1.5 text-on-surface font-medium">#{r.id}</td>
                            <td className="px-3 py-1.5">{r.Age}</td>
                            <td className="px-3 py-1.5">{r.Gender}</td>
                            <td className="px-3 py-1.5">{r.Tenure}m</td>
                            <td className="px-3 py-1.5">{r['Contract Length']}</td>
                            <td className="px-3 py-1.5">{r['Support Calls']}</td>
                            <td className="px-3 py-1.5">{r['Payment Delay']}d</td>
                            <td className="px-3 py-1.5">${r['Total Spend']}</td>
                            <td className="px-3 py-1.5">
                              {r.isValid ? (
                                <span className="text-emerald-400 font-semibold flex items-center gap-1">
                                  <CheckCircle2 className="w-3.5 h-3.5" /> Valid
                                </span>
                              ) : (
                                <span className="text-rose-400 font-semibold flex items-center gap-1">
                                  <AlertCircle className="w-3.5 h-3.5" /> Invalid
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {parsedRecords.length > 10 && (
                    <div className="text-[11px] text-outline text-right font-mono">
                      Showing first 10 rows of {parsedRecords.length} total parsed records
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Batch Prediction Results Section */}
          {batchResult && (
            <div className="p-6 rounded-2xl bg-surface-container-lowest border border-primary/30 shadow-sm space-y-6 animate-in fade-in duration-200">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-outline-variant">
                <div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                    <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                      Batch Prediction Results ({batchResult.total_records} Records Processed)
                    </h2>
                  </div>
                  <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">
                    Model: <strong>{batchResult.model_name}</strong> &bull; Microservice Endpoint: <code>http://ml-service:8000/predict/batch</code>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleExportResultsCsv}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white font-body-sm text-body-sm font-semibold transition-all shadow-sm cursor-pointer shrink-0"
                >
                  <Download className="w-4 h-4" />
                  <span>Export Results CSV</span>
                </button>
              </div>

              {/* KPI Summary Tiles */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="p-4 rounded-xl bg-surface-container-low border border-outline-variant text-center">
                  <div className="font-label-sm text-label-sm text-outline uppercase">Total Scored</div>
                  <div className="text-2xl font-mono font-bold text-on-surface mt-1">
                    {batchResult.total_records}
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-surface-container-low border border-rose-500/30 text-center">
                  <div className="font-label-sm text-label-sm text-rose-400 uppercase font-semibold">Classified Churned</div>
                  <div className="text-2xl font-mono font-bold text-rose-400 mt-1">
                    {batchResult.churn_count}
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-surface-container-low border border-emerald-500/30 text-center">
                  <div className="font-label-sm text-label-sm text-emerald-400 uppercase font-semibold">Classified Retained</div>
                  <div className="text-2xl font-mono font-bold text-emerald-400 mt-1">
                    {batchResult.retention_count}
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-surface-container-low border border-amber-500/30 text-center">
                  <div className="font-label-sm text-label-sm text-amber-400 uppercase font-semibold">Avg Churn Risk</div>
                  <div className="text-2xl font-mono font-bold text-amber-400 mt-1">
                    {batchResult.predictions
                      ? `${(
                          (batchResult.predictions.reduce((acc, p) => acc + p.churn_probability, 0) /
                            batchResult.predictions.length) *
                          100
                        ).toFixed(1)}%`
                      : '0.0%'}
                  </div>
                </div>
              </div>

              {/* Batch Prediction Data Table */}
              <div className="overflow-x-auto border border-outline-variant rounded-xl">
                <table className="w-full text-left text-xs font-mono">
                  <thead className="bg-surface-container-low text-outline uppercase border-b border-outline-variant">
                    <tr>
                      <th className="px-4 py-3">Customer ID</th>
                      <th className="px-4 py-3">Profile Snapshot</th>
                      <th className="px-4 py-3">Prediction</th>
                      <th className="px-4 py-3">Churn Risk %</th>
                      <th className="px-4 py-3">Risk Level</th>
                      <th className="px-4 py-3">Recommended Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant">
                    {batchResult.predictions.map((p, idx) => {
                      const orig = parsedRecords[idx] || {};
                      const riskLevel =
                        p.churn_probability >= 0.65
                          ? 'High Risk'
                          : p.churn_probability >= 0.35
                          ? 'Medium Risk'
                          : 'Low Risk';

                      const actionText =
                        p.churn_probability >= 0.65
                          ? 'Trigger Immediate VIP Retention Outreach & Discount'
                          : p.churn_probability >= 0.35
                          ? 'Schedule Proactive Support Call & Upgrade Offer'
                          : 'Low Risk - Standard Product Nurture Campaign';

                      return (
                        <tr key={idx} className="hover:bg-surface-container-low/50">
                          <td className="px-4 py-3 text-on-surface font-semibold">Customer #{idx + 1}</td>
                          <td className="px-4 py-3 text-outline font-sans">
                            {orig.Age || 40}y, {orig.Gender || 'F'}, {orig.Tenure || 12}m tenure, {orig['Contract Length'] || 'Monthly'}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`px-2 py-0.5 rounded font-semibold text-[11px] ${
                                p.prediction === 1
                                  ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                                  : 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                              }`}
                            >
                              {p.prediction === 1 ? 'CHURNED (1)' : 'RETAINED (0)'}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-bold text-on-surface">
                            {(p.churn_probability * 100).toFixed(1)}%
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`font-semibold ${
                                p.churn_probability >= 0.65
                                  ? 'text-rose-400'
                                  : p.churn_probability >= 0.35
                                  ? 'text-amber-400'
                                  : 'text-emerald-400'
                              }`}
                            >
                              {riskLevel}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-sans text-on-surface-variant font-medium">
                            {actionText}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {batchError && (
            <div className="p-4 rounded-xl bg-error/10 border border-error/30 text-error flex items-start gap-3">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-sm">Batch Prediction Offline</div>
                <div className="text-xs text-on-surface-variant mt-0.5">{batchError}</div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
