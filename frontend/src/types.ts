export type NavigationPath =
  | 'overview'
  | 'churn-analysis'
  | 'model-evaluation'
  | 'datasets'
  | 'retail-segmentation';

export type DatasetState =
  | 'state-healthy'
  | 'state-uploading'
  | 'state-validation-failed'
  | 'state-empty'
  | 'state-validation-success';

export interface CustomerSegment {
  id: string;
  name: string;
  share: string;
  count: number;
  pct: number;
  aov: string;
  avgSpend: string;
  avgOrders: number;
  recency: string;
  recencyDays: number;
  freqIndex: string;
  color: string;
  aovContext: string;
  recencyContext: string;
  behavior: string;
  strategy: string;
}

export interface ChurnCustomer {
  id: string;
  tenure: string;
  tenureMonths: number;
  monthlyCharges: number;
  risk: number;
  riskCategory: 'High Risk' | 'Medium' | 'Low Risk';
  contractType: string;
  paymentMethod: string;
  techSupport: string;
  onlineSecurity: string;
  paperlessBilling: string;
  internetService: string;
  shapContributions: {
    feature: string;
    value: number;
    isPositive: boolean;
  }[];
}

export interface ModelArtifact {
  id: string;
  name: string;
  task: string;
  version: string;
  sha: string;
  dataset: string;
  datasetRows: string;
  datasetFeatures: string;
  primaryMetric: string;
  secondaryMetric: string;
  stage: 'Production' | 'Staging (Canary)' | 'Baseline' | 'Archived';
  stageTag?: string;
  trainedAt: string;
  trainedDate: string;
  framework: string;
  serialization: string;
  fileSize: string;
  s3Uri: string;
  checksum: string;
  gitCommit: string;
  commitMessage: string;
  hyperparameters: Record<string, string | number>;
  pythonEnv: string;
  coreLibraries: string;
  encoders: string;
}

export interface ActivityJob {
  id: string;
  name: string;
  dataset: string;
  model: string;
  status: 'Completed' | 'Converged' | 'Evaluated';
  lastUpdated: string;
  icon: string;
  iconColor: string;
  logs: string[];
}
