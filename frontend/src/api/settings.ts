/**
 * Settings & Services API Module
 */
import { apiFetch } from './client';

export interface PlatformPreferences {
  minRocAucThreshold: number;
  trainSplit: number;
  randomSeed: number;
  autoCanaryRamp: boolean;
  treeShapFastPath: boolean;
  driftAlerts: boolean;
  imputationPolicy: 'median' | 'mean' | 'knn' | 'drop';
  maxBatchUploadMB: number;
  autoCastNumerics: boolean;
  isPersisted?: boolean;
  updatedAt?: string;
}

export interface ServiceNode {
  id: string;
  name: string;
  description: string;
  protocol: string;
  host: string;
  latencyMs: number;
  status: 'Operational' | 'Degraded' | 'Offline' | 'Not Configured';
  uptime: string;
  isPinging?: boolean;
  error?: string;
}

export async function fetchSettings(): Promise<PlatformPreferences> {
  return apiFetch<PlatformPreferences>('/settings');
}

export async function saveSettings(
  preferences: Partial<PlatformPreferences>,
): Promise<PlatformPreferences> {
  return apiFetch<PlatformPreferences>('/settings', {
    method: 'PUT',
    body: JSON.stringify(preferences),
  });
}

export async function fetchServices(): Promise<ServiceNode[]> {
  return apiFetch<ServiceNode[]>('/services');
}

export async function pingService(serviceId: string): Promise<ServiceNode> {
  return apiFetch<ServiceNode>(`/services/${serviceId}/ping`, {
    method: 'POST',
  });
}
