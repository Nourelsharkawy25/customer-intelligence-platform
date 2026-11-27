/**
 * Health & Readiness API Service
 * Accurately distinguishes backend liveness from database readiness.
 */
import { apiFetch, ApiError } from './client';

export interface LivenessResponse {
  status: 'ok';
  service: string;
  uptimeSeconds: number;
  timestamp: string;
}

export interface ReadinessResponse {
  status: 'ok' | 'error';
  service: string;
  database: {
    status: 'up' | 'down';
    latencyMs?: number;
    error?: string;
  };
  timestamp: string;
}

export type ConnectivityState =
  | 'checking'
  | 'fully-operational' // Backend OK & PostgreSQL UP
  | 'db-degraded'       // Backend OK, but PostgreSQL is DOWN
  | 'backend-offline';  // Backend API is completely unreachable

export interface SystemStatus {
  state: ConnectivityState;
  backendUptimeSeconds?: number;
  dbLatencyMs?: number;
  dbStatus?: 'up' | 'down';
  errorDetails?: string;
  lastChecked: Date;
}

export async function fetchLiveness(): Promise<LivenessResponse> {
  return apiFetch<LivenessResponse>('/health');
}

export async function fetchReadiness(): Promise<ReadinessResponse> {
  return apiFetch<ReadinessResponse>('/health/ready');
}

/**
 * Checks overall system health by distinguishing backend liveness from database readiness.
 * Guarantees that if the backend is reachable but PostgreSQL is down, it reports 'db-degraded'
 * rather than claiming the backend API is disconnected.
 */
export async function checkSystemHealth(): Promise<SystemStatus> {
  let backendOk = false;
  let backendUptime: number | undefined;

  // 1. Check Backend Liveness Probe
  try {
    const liveness = await fetchLiveness();
    if (liveness && liveness.status === 'ok') {
      backendOk = true;
      backendUptime = liveness.uptimeSeconds;
    }
  } catch (err) {
    backendOk = false;
  }

  // If backend itself is unreachable, report backend-offline
  if (!backendOk) {
    return {
      state: 'backend-offline',
      lastChecked: new Date(),
      errorDetails: 'Backend API server is unreachable at http://localhost:3001',
    };
  }

  // 2. Check Database Readiness Probe
  try {
    const readiness = await fetchReadiness();
    if (readiness.database?.status === 'up') {
      return {
        state: 'fully-operational',
        backendUptimeSeconds: backendUptime,
        dbStatus: 'up',
        dbLatencyMs: readiness.database.latencyMs,
        lastChecked: new Date(),
      };
    } else {
      return {
        state: 'db-degraded',
        backendUptimeSeconds: backendUptime,
        dbStatus: 'down',
        errorDetails: readiness.database?.error || 'PostgreSQL connection failed',
        lastChecked: new Date(),
      };
    }
  } catch (err) {
    // If readiness endpoint returned 503, the response envelope is captured in ApiError details
    if (err instanceof ApiError && err.details) {
      const details = err.details as ReadinessResponse;
      return {
        state: 'db-degraded',
        backendUptimeSeconds: backendUptime,
        dbStatus: 'down',
        errorDetails: details?.database?.error || 'Database is down or unreachable',
        lastChecked: new Date(),
      };
    }

    return {
      state: 'db-degraded',
      backendUptimeSeconds: backendUptime,
      dbStatus: 'down',
      errorDetails: err instanceof Error ? err.message : 'Database readiness check failed',
      lastChecked: new Date(),
    };
  }
}
