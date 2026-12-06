import React, { useState, useRef } from 'react';
import { NavigationPath } from '../types';
import {
  predictChurn,
  explainChurn,
  predictChurnBatch,
  CustomerPredictionInput,
  ChurnPredictionResult,
  ChurnExplanationResult,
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
  Zap,
  TrendingUp,
  TrendingDown,
  Minus,
  Sparkles,
  FileSpreadsheet,
  Download
} from 'lucide-react';

interface ChurnAnalysisViewProps {
  onNavigate: (path: NavigationPath) => void;
}

interface ParsedCsvRecord extends CustomerPredictionInput {
  id: number;
  actualChurn?: 0 | 1;
  isValid: boolean;
  validationError?: string;
}

function buildStrictPayload(input: CustomerPredictionInput): CustomerPredictionInput {
  const tenure = Number(input.Tenure);
  const usage = Number(input['Usage Frequency']);
  const calls = Number(input['Support Calls']);
  const totalSpend = Number(input['Total Spend']);

  return {
    Age: Number(input.Age),
    Gender: input.Gender,
    Tenure: tenure,
    'Usage Frequency': usage,
    'Support Calls': calls,
    'Payment Delay': Number(input['Payment Delay']),
    'Subscription Type': input['Subscription Type'],
    'Contract Length': input['Contract Length'],
    'Total Spend': totalSpend,
    'Last Interaction': Number(input['Last Interaction']),
    Spend_Per_Tenure:
      input.Spend_Per_Tenure ?? totalSpend / (tenure > 0 ? tenure : 1),
    Support_Calls_Per_Usage:
      input.Support_Calls_Per_Usage ?? calls / (usage > 0 ? usage : 1),
  };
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
    Spend_Per_Tenure: 620 / 18,
    Support_Calls_Per_Usage: 3 / 14,
  });
  const [isScoring, setIsScoring] = useState(false);
  const [scoringResult, setScoringResult] = useState<ChurnPredictionResult | null>(null);
  const [scoringError, setScoringError] = useState<string | null>(null);
  const [lastScoredPayload, setLastScoredPayload] = useState<CustomerPredictionInput | null>(null);

  // Individual SHAP Explanation State
  const [isExplaining, setIsExplaining] = useState(false);
  const [explanationResult, setExplanationResult] = useState<ChurnExplanationResult | null>(null);
  const [explanationError, setExplanationError] = useState<string | null>(null);

  // Batch CSV Upload State
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [parsedRecords, setParsedRecords] = useState<ParsedCsvRecord[]>([]);
  const [scoredBatchRecords, setScoredBatchRecords] = useState<ParsedCsvRecord[]>([]);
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
      updated.Spend_Per_Tenure = spend / (tenure > 0 ? tenure : 1);
      updated.Support_Calls_Per_Usage = calls / (usage > 0 ? usage : 1);
      return updated;
    });
  };

  const handleScoreCustomer = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setIsScoring(true);
    setScoringError(null);
    setExplanationResult(null);
    setExplanationError(null);
    try {
      const payload = buildStrictPayload(scoringInput);
      const result = await predictChurn(payload);
      setScoringResult(result);
      setLastScoredPayload(payload);
    } catch (err: any) {
      setScoringError(
        err.message || 'Failed to predict churn. Ensure ml-service container is running on port 8000 and backend is reachable.'
      );
    } finally {
      setIsScoring(false);
    }
  };

  const handleExplainPrediction = async () => {
    const payload = lastScoredPayload || buildStrictPayload(scoringInput);
    setIsExplaining(true);
    setExplanationError(null);
    try {
      const result = await explainChurn(payload);
      setExplanationResult(result);
    } catch (err: any) {
      setExplanationError(
        err.message || 'SHAP explanation is currently unavailable (ML service returned an error). Your main prediction remains valid.'
      );
    } finally {
      setIsExplaining(false);
    }
  };

  // CSV Parsing Engine (supports ',' and ';' delimiters without silently fabricating defaults)
  const parseCSVContent = (text: string) => {
    const lines = text.split(/\r\n|\n/).filter((line) => line.trim() !== '');
    if (lines.length < 2) {
      setParsedRecords([]);
      setParseError('CSV file must contain a header row and at least one data row.');
      return;
    }

    const headerLine = lines[0];
    const commaCount = (headerLine.match(/,/g) || []).length;
    const semicolonCount = (headerLine.match(/;/g) || []).length;
    const delimiter = semicolonCount > commaCount ? ';' : ',';

    const headers = headerLine.split(delimiter).map((h) => h.trim().replace(/^["']|["']$/g, ''));
    const lowerHeaderSet = new Set(headers.map((h) => h.toLowerCase()));

    const getCell = (rowObj: Record<string, string>, aliases: string[]): string | undefined => {
      for (const alias of aliases) {
        if (rowObj[alias] !== undefined) return rowObj[alias];
      }
      const lowerKey = Object.keys(rowObj).find((k) =>
        aliases.some((alias) => alias.toLowerCase() === k.toLowerCase()),
      );
      return lowerKey ? rowObj[lowerKey] : undefined;
    };

    const parseFiniteNumber = (raw: string | undefined): number => {
      if (raw === undefined || raw.trim() === '') return NaN;
      const parsed = Number(raw.trim());
      return Number.isFinite(parsed) ? parsed : NaN;
    };

    const requiredHeaderGroups = [
      ['Age', 'age'],
      ['Gender', 'gender'],
      ['Tenure', 'tenure'],
      ['Usage Frequency', 'usage_frequency', 'UsageFrequency'],
      ['Support Calls', 'support_calls', 'SupportCalls'],
      ['Payment Delay', 'payment_delay', 'PaymentDelay'],
      ['Subscription Type', 'subscription_type', 'SubscriptionType'],
      ['Contract Length', 'contract_length', 'ContractLength'],
      ['Total Spend', 'total_spend', 'TotalSpend'],
      ['Last Interaction', 'last_interaction', 'LastInteraction'],
    ];

    const missingGroups = requiredHeaderGroups.filter(
      (aliases) => !aliases.some((a) => lowerHeaderSet.has(a.toLowerCase())),
    );
    if (missingGroups.length > 0) {
      setParsedRecords([]);
      setParseError(
        `Missing required CSV columns: ${missingGroups.map((g) => g[0]).join(', ')}. Detected delimiter: '${delimiter}'.`,
      );
      return;
    }

    const records: ParsedCsvRecord[] = [];

    for (let i = 1; i < lines.length; i++) {
      const row = lines[i].split(delimiter).map((cell) => cell.trim().replace(/^["']|["']$/g, ''));
      if (row.length < headers.length) continue;

      const rowObj: Record<string, string> = {};
      headers.forEach((header, index) => {
        rowObj[header] = row[index] ?? '';
      });

      const age = parseFiniteNumber(getCell(rowObj, ['Age', 'age']));
      const gender = (getCell(rowObj, ['Gender', 'gender']) ?? '').trim();
      const tenure = parseFiniteNumber(getCell(rowObj, ['Tenure', 'tenure']));
      const usageFreq = parseFiniteNumber(
        getCell(rowObj, ['Usage Frequency', 'usage_frequency', 'UsageFrequency']),
      );
      const supportCalls = parseFiniteNumber(
        getCell(rowObj, ['Support Calls', 'support_calls', 'SupportCalls']),
      );
      const paymentDelay = parseFiniteNumber(
        getCell(rowObj, ['Payment Delay', 'payment_delay', 'PaymentDelay']),
      );
      const subType = (
        getCell(rowObj, ['Subscription Type', 'subscription_type', 'SubscriptionType']) ?? ''
      ).trim();
      const contract = (
        getCell(rowObj, ['Contract Length', 'contract_length', 'ContractLength']) ?? ''
      ).trim();
      const spend = parseFiniteNumber(getCell(rowObj, ['Total Spend', 'total_spend', 'TotalSpend']));
      const lastInteract = parseFiniteNumber(
        getCell(rowObj, ['Last Interaction', 'last_interaction', 'LastInteraction']),
      );

      const rawSpendPerTenure = parseFiniteNumber(getCell(rowObj, ['Spend_Per_Tenure']));
      const rawCallsPerUsage = parseFiniteNumber(getCell(rowObj, ['Support_Calls_Per_Usage']));
      const rawChurn = parseFiniteNumber(getCell(rowObj, ['Churn', 'churn']));
      const actualChurn: 0 | 1 | undefined =
        rawChurn === 0 || rawChurn === 1 ? (rawChurn as 0 | 1) : undefined;

      const hasValidNumbers =
        Number.isFinite(age) &&
        Number.isFinite(tenure) &&
        Number.isFinite(usageFreq) &&
        Number.isFinite(supportCalls) &&
        Number.isFinite(paymentDelay) &&
        Number.isFinite(spend) &&
        Number.isFinite(lastInteract);

      const hasValidCategories =
        ['Female', 'Male'].includes(gender) &&
        ['Basic', 'Standard', 'Premium'].includes(subType) &&
        ['Monthly', 'Quarterly', 'Annual'].includes(contract);

      const isValid = hasValidNumbers && hasValidCategories;

      const spendPerTenure = Number.isFinite(rawSpendPerTenure)
        ? rawSpendPerTenure
        : Number.isFinite(spend) && Number.isFinite(tenure)
        ? spend / (tenure > 0 ? tenure : 1)
        : 0;

      const callsPerUsage = Number.isFinite(rawCallsPerUsage)
        ? rawCallsPerUsage
        : Number.isFinite(supportCalls) && Number.isFinite(usageFreq)
        ? supportCalls / (usageFreq > 0 ? usageFreq : 1)
        : 0;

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
        Spend_Per_Tenure: spendPerTenure,
        Support_Calls_Per_Usage: callsPerUsage,
        ...(actualChurn !== undefined ? { actualChurn } : {}),
        isValid,
        validationError: isValid ? undefined : 'Missing numeric value or invalid categorical value',
      });
    }

    if (records.length === 0) {
      setParsedRecords([]);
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
    setScoredBatchRecords([]);

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      parseCSVContent(text);
    };
    reader.readAsText(file);
  };

  const handleRunBatchFromCsv = async () => {
    const validRecords = parsedRecords.filter((r) => r.isValid);
    if (validRecords.length === 0) {
      setBatchError('No valid customer records found in CSV. Check column types and categorical values.');
      return;
    }
    setIsRunningBatch(true);
    setBatchError(null);

    try {
      const payload: CustomerPredictionInput[] = validRecords.map((r) => buildStrictPayload(r));

      const result = await predictChurnBatch(payload);
      setScoredBatchRecords(validRecords);
      setBatchResult(result);
    } catch (err: any) {
      setBatchError(err.message || 'Batch prediction failed. Ensure backend and ml-service are operational.');
    } finally {
      setIsRunningBatch(false);
    }
  };

  const handleExportResultsCsv = () => {
    if (!batchResult || !batchResult.predictions || batchResult.predictions.length === 0) return;

    const hasGroundTruth = scoredBatchRecords.some((r) => r.actualChurn !== undefined);
    let csvContent = hasGroundTruth
      ? 'Customer_ID,Age,Gender,Tenure,Contract_Length,Support_Calls,Payment_Delay,Total_Spend,Actual_Churn,Churn_Probability,Prediction_Label,Risk_Classification,Recommended_Action\n'
      : 'Customer_ID,Age,Gender,Tenure,Contract_Length,Support_Calls,Payment_Delay,Total_Spend,Churn_Probability,Prediction_Label,Risk_Classification,Recommended_Action\n';

    batchResult.predictions.forEach((p, idx) => {
      const orig = scoredBatchRecords[idx] ?? parsedRecords[idx];
      const probPct = (p.churn_probability * 100).toFixed(1);
      const label = p.prediction === 1 ? 'Churned' : 'Retained';
      const risk = p.churn_probability >= 0.65 ? 'High Risk' : p.churn_probability >= 0.35 ? 'Medium Risk' : 'Low Risk';
      const action =
        p.churn_probability >= 0.65
          ? 'Trigger Immediate VIP Retention Outreach & Retention Discount'
          : p.churn_probability >= 0.35
          ? 'Schedule Proactive Support Call & Annual Upgrade Offer'
          : 'Low Risk - Standard Product Nurture Campaign';

      const actualCol = hasGroundTruth
        ? `,${orig?.actualChurn !== undefined ? (orig.actualChurn === 1 ? 'Churned (1)' : 'Retained (0)') : ''}`
        : '';

      csvContent += `${idx + 1},${orig?.Age ?? ''},${orig?.Gender ?? ''},${orig?.Tenure ?? ''},${orig?.['Contract Length'] ?? ''},${orig?.['Support Calls'] ?? ''},${orig?.['Payment Delay'] ?? ''},${orig?.['Total Spend'] ?? ''}${actualCol},${probPct}%,${label},${risk},"${action}"\n`;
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
                  setLastScoredPayload(null);
                  setExplanationResult(null);
                  setExplanationError(null);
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
                  setLastScoredPayload(null);
                  setExplanationResult(null);
                  setExplanationError(null);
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

                <div className="flex items-center gap-2 flex-wrap">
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

                  <button
                    type="button"
                    onClick={handleExplainPrediction}
                    disabled={isExplaining}
                    className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-surface-container hover:bg-surface-container-high text-primary border border-primary/30 font-label-sm text-label-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {isExplaining ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    <span>{isExplaining ? 'Explaining...' : explanationResult ? 'Refresh Explanation' : 'Explain Prediction'}</span>
                  </button>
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

              {/* Graceful SHAP Explanation Error (Main prediction stays intact) */}
              {explanationError && (
                <div className="p-3.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-on-surface flex items-start gap-3">
                  <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <div className="font-label-sm text-label-sm font-semibold text-amber-400">
                      SHAP Explanation Unavailable
                    </div>
                    <div className="font-body-sm text-xs text-on-surface-variant">
                      {explanationError}
                    </div>
                  </div>
                </div>
              )}

              {/* Individual SHAP Feature Attribution Panel */}
              {explanationResult && (() => {
                const sortedFeatures = [...explanationResult.features].sort(
                  (a, b) => Math.abs(b.shap_value) - Math.abs(a.shap_value)
                );
                const maxAbsShap = Math.max(
                  ...sortedFeatures.map((f) => Math.abs(f.shap_value)),
                  0.0001
                );
                const netShift =
                  explanationResult.churn_probability - explanationResult.baseline_churn_probability;

                return (
                  <div className="pt-4 mt-2 border-t border-outline-variant space-y-4 animate-in fade-in duration-200">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-primary" />
                        <h3 className="font-headline-sm text-label-md font-semibold text-on-surface">
                          SHAP Prediction Drivers ({explanationResult.model_name})
                        </h3>
                      </div>
                      <span className="font-mono text-[11px] text-outline">
                        POST /api/churn/explain
                      </span>
                    </div>

                    {/* Baseline vs Final Churn Probability */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="p-3 rounded-lg bg-surface-container border border-outline-variant">
                        <div className="text-[11px] text-outline font-label-sm uppercase">
                          Baseline Probability
                        </div>
                        <div className="font-mono font-bold text-base text-on-surface mt-0.5">
                          {(explanationResult.baseline_churn_probability * 100).toFixed(2)}%
                        </div>
                      </div>

                      <div className="p-3 rounded-lg bg-surface-container border border-outline-variant">
                        <div className="text-[11px] text-outline font-label-sm uppercase">
                          Net SHAP Shift
                        </div>
                        <div
                          className={`font-mono font-bold text-base mt-0.5 ${
                            netShift > 0
                              ? 'text-rose-400'
                              : netShift < 0
                              ? 'text-emerald-400'
                              : 'text-on-surface'
                          }`}
                        >
                          {netShift >= 0 ? '+' : ''}
                          {(netShift * 100).toFixed(2)}%
                        </div>
                      </div>

                      <div className="p-3 rounded-lg bg-surface-container border border-primary/30">
                        <div className="text-[11px] text-primary font-label-sm uppercase font-semibold">
                          Final Churn Probability
                        </div>
                        <div className="font-mono font-bold text-base text-on-surface mt-0.5">
                          {(explanationResult.churn_probability * 100).toFixed(2)}%
                        </div>
                      </div>
                    </div>

                    {/* Per-Feature SHAP Contributions */}
                    <div className="space-y-2">
                      {sortedFeatures.map((item) => {
                        const isIncrease = item.impact === 'increases_churn';
                        const isDecrease = item.impact === 'decreases_churn';
                        const barWidth = Math.max(2, (Math.abs(item.shap_value) / maxAbsShap) * 100);
                        const signedShap = `${item.shap_value > 0 ? '+' : ''}${item.shap_value.toFixed(4)}`;

                        return (
                          <div
                            key={item.feature}
                            className={`p-2.5 rounded-lg border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                              isIncrease
                                ? 'bg-rose-500/5 border-rose-500/25'
                                : isDecrease
                                ? 'bg-emerald-500/5 border-emerald-500/25'
                                : 'bg-surface-container border-outline-variant'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-[200px]">
                              {isIncrease ? (
                                <TrendingUp className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                              ) : isDecrease ? (
                                <TrendingDown className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                              ) : (
                                <Minus className="w-3.5 h-3.5 text-outline shrink-0" />
                              )}
                              <span className="font-sans text-xs font-semibold text-on-surface">
                                {item.feature}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-surface-container-high font-mono text-[11px] text-on-surface-variant">
                                {String(item.value)}
                              </span>
                            </div>

                            <div className="flex items-center gap-3 flex-1 sm:max-w-xs">
                              <div className="flex-1 h-2 rounded-full bg-surface-container-high overflow-hidden border border-outline-variant/60">
                                <div
                                  className={`h-full rounded-full transition-all duration-300 ${
                                    isIncrease
                                      ? 'bg-rose-500'
                                      : isDecrease
                                      ? 'bg-emerald-500'
                                      : 'bg-outline/50'
                                  }`}
                                  style={{ width: `${barWidth}%` }}
                                />
                              </div>

                              <span
                                className={`font-mono text-xs font-bold w-20 text-right shrink-0 ${
                                  isIncrease
                                    ? 'text-rose-400'
                                    : isDecrease
                                    ? 'text-emerald-400'
                                    : 'text-outline'
                                }`}
                              >
                                {signedShap}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Interpretation Helper Text */}
                    <p className="text-[11px] text-on-surface-variant font-sans leading-relaxed">
                      {explanationResult.interpretation}
                    </p>
                  </div>
                );
              })()}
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
          {batchResult && (() => {
            const predictions = batchResult.predictions || [];
            const totalScored = batchResult.total_records ?? batchResult.count ?? predictions.length;
            const churnedCount =
              batchResult.churn_count ?? predictions.filter((p) => p.prediction === 1).length;
            const retainedCount =
              batchResult.retention_count ?? predictions.filter((p) => p.prediction === 0).length;
            const avgChurnRiskPct =
              predictions.length > 0
                ? (predictions.reduce((acc, p) => acc + p.churn_probability, 0) / predictions.length) * 100
                : (batchResult.average_churn_probability ?? 0) * 100;
            const modelName = batchResult.model_name || 'Gradient Boosting(Tuned)';

            const groundTruthRows = predictions
              .map((p, idx) => ({
                pred: p.prediction,
                actual: (scoredBatchRecords[idx] ?? parsedRecords[idx])?.actualChurn,
              }))
              .filter((row): row is { pred: 0 | 1; actual: 0 | 1 } => row.actual !== undefined);
            const hasGroundTruth = groundTruthRows.length > 0;
            const actualChurned = groundTruthRows.filter((r) => r.actual === 1).length;
            const actualRetained = groundTruthRows.filter((r) => r.actual === 0).length;
            const matchedCount = groundTruthRows.filter((r) => r.actual === r.pred).length;

            return (
              <div className="p-6 rounded-2xl bg-surface-container-lowest border border-primary/30 shadow-sm space-y-6 animate-in fade-in duration-200">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-outline-variant">
                  <div>
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                      <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                        Batch Prediction Results ({totalScored} Records Processed)
                      </h2>
                    </div>
                    <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">
                      Model: <strong>{modelName}</strong> &bull; Microservice Endpoint: <code>http://ml-service:8000/predict/batch</code>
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
                      {totalScored}
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-surface-container-low border border-rose-500/30 text-center">
                    <div className="font-label-sm text-label-sm text-rose-400 uppercase font-semibold">Classified Churned</div>
                    <div className="text-2xl font-mono font-bold text-rose-400 mt-1">
                      {churnedCount}
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-surface-container-low border border-emerald-500/30 text-center">
                    <div className="font-label-sm text-label-sm text-emerald-400 uppercase font-semibold">Classified Retained</div>
                    <div className="text-2xl font-mono font-bold text-emerald-400 mt-1">
                      {retainedCount}
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-surface-container-low border border-amber-500/30 text-center">
                    <div className="font-label-sm text-label-sm text-amber-400 uppercase font-semibold">Avg Churn Risk</div>
                    <div className="text-2xl font-mono font-bold text-amber-400 mt-1">
                      {avgChurnRiskPct.toFixed(1)}%
                    </div>
                  </div>
                </div>

                {/* Ground-Truth Evaluation Bar (Shown ONLY when CSV includes Churn target column) */}
                {hasGroundTruth && (
                  <div className="p-3.5 rounded-xl bg-surface-container-low border border-outline-variant flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
                    <span className="text-on-surface font-semibold font-sans">
                      Ground-Truth Comparison (<code>Churn</code> column preserved locally, excluded from inference):
                    </span>
                    <div className="flex flex-wrap items-center gap-4">
                      <span className="text-outline">
                        Actual Retained: <strong className="text-emerald-400">{actualRetained}</strong>
                      </span>
                      <span className="text-outline">
                        Actual Churned: <strong className="text-rose-400">{actualChurned}</strong>
                      </span>
                      <span className="text-outline">
                        Exact Matches:{' '}
                        <strong className="text-primary">
                          {matchedCount}/{groundTruthRows.length} (
                          {((matchedCount / groundTruthRows.length) * 100).toFixed(1)}%)
                        </strong>
                      </span>
                    </div>
                  </div>
                )}

                {/* Batch Prediction Data Table */}
                <div className="overflow-x-auto border border-outline-variant rounded-xl">
                  <table className="w-full text-left text-xs font-mono">
                    <thead className="bg-surface-container-low text-outline uppercase border-b border-outline-variant">
                      <tr>
                        <th className="px-4 py-3">Customer ID</th>
                        <th className="px-4 py-3">Profile Snapshot</th>
                        {hasGroundTruth && <th className="px-4 py-3">Actual</th>}
                        <th className="px-4 py-3">Prediction</th>
                        <th className="px-4 py-3">Churn Risk %</th>
                        <th className="px-4 py-3">Risk Level</th>
                        <th className="px-4 py-3">Recommended Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant">
                      {predictions.map((p, idx) => {
                        const orig = scoredBatchRecords[idx] ?? parsedRecords[idx];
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
                              {orig?.Age ?? '—'}y, {orig?.Gender ?? '—'}, {orig?.Tenure ?? '—'}m tenure, {orig?.['Contract Length'] ?? '—'}
                            </td>
                            {hasGroundTruth && (
                              <td className="px-4 py-3">
                                {orig?.actualChurn !== undefined ? (
                                  <span
                                    className={`px-2 py-0.5 rounded font-semibold text-[11px] ${
                                      orig.actualChurn === 1
                                        ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                                        : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                                    }`}
                                  >
                                    {orig.actualChurn === 1 ? 'CHURNED (1)' : 'RETAINED (0)'}
                                  </span>
                                ) : (
                                  '—'
                                )}
                              </td>
                            )}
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
            );
          })()}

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
