import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateSettingsDto } from './dto/update-settings.dto';
import * as fs from 'fs';
import * as path from 'path';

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

export const DEFAULT_PREFERENCES: PlatformPreferences = {
  minRocAucThreshold: 0.90,
  trainSplit: 80,
  randomSeed: 42,
  autoCanaryRamp: true,
  treeShapFastPath: true,
  driftAlerts: true,
  imputationPolicy: 'median',
  maxBatchUploadMB: 250,
  autoCastNumerics: true,
  isPersisted: false,
};

export type ServiceStatus = 'Operational' | 'Degraded' | 'Offline' | 'Not Configured';

export interface ServiceNodeDto {
  id: string;
  name: string;
  description: string;
  protocol: string;
  host: string;
  latencyMs: number;
  status: ServiceStatus;
  uptime: string;
  isPinging?: boolean;
  error?: string;
}

@Injectable()
export class SettingsService {
  private readonly logger = new Logger(SettingsService.name);
  private readonly PREFERENCES_KEY = 'platform_preferences';

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Retrieves saved platform preferences from PostgreSQL.
   * If not yet saved in database, returns standard defaults with isPersisted: false.
   */
  async getSettings(): Promise<PlatformPreferences> {
    try {
      const record = await this.prisma.platformSetting.findUnique({
        where: { key: this.PREFERENCES_KEY },
      });

      if (!record) {
        return { ...DEFAULT_PREFERENCES, isPersisted: false };
      }

      const savedData = record.valueJson as unknown as Partial<PlatformPreferences>;
      return {
        ...DEFAULT_PREFERENCES,
        ...savedData,
        isPersisted: true,
        updatedAt: record.updatedAt.toISOString(),
      };
    } catch (error) {
      this.logger.error(`Failed to retrieve settings from DB: ${error.message}`);
      throw error;
    }
  }

  /**
   * Validates and persists updated platform preferences to PostgreSQL.
   */
  async updateSettings(dto: UpdateSettingsDto): Promise<PlatformPreferences> {
    const current = await this.getSettings();

    const merged: PlatformPreferences = {
      minRocAucThreshold: dto.minRocAucThreshold ?? current.minRocAucThreshold,
      trainSplit: dto.trainSplit ?? current.trainSplit,
      randomSeed: dto.randomSeed ?? current.randomSeed,
      autoCanaryRamp: dto.autoCanaryRamp ?? current.autoCanaryRamp,
      treeShapFastPath: dto.treeShapFastPath ?? current.treeShapFastPath,
      driftAlerts: dto.driftAlerts ?? current.driftAlerts,
      imputationPolicy: dto.imputationPolicy ?? current.imputationPolicy,
      maxBatchUploadMB: dto.maxBatchUploadMB ?? current.maxBatchUploadMB,
      autoCastNumerics: dto.autoCastNumerics ?? current.autoCastNumerics,
    };

    const record = await this.prisma.platformSetting.upsert({
      where: { key: this.PREFERENCES_KEY },
      create: {
        key: this.PREFERENCES_KEY,
        valueJson: merged as any,
        description: 'User-configured platform preferences and provisional modeling parameters',
      },
      update: {
        valueJson: merged as any,
      },
    });

    this.logger.log('Platform preferences successfully persisted to database.');

    return {
      ...merged,
      isPersisted: true,
      updatedAt: record.updatedAt.toISOString(),
    };
  }

  /**
   * Checks the health and measures real round-trip latency of all platform services.
   * Does NOT report fake or fabricated latency.
   */
  async getServices(): Promise<ServiceNodeDto[]> {
    const [pgService, backendService, storageService, mlService] = await Promise.all([
      this.checkPostgresService(),
      this.checkBackendService(),
      this.checkStorageService(),
      this.checkMlService(),
    ]);

    return [pgService, backendService, storageService, mlService];
  }

  /**
   * Pings a specific service on demand and returns the freshly measured status.
   */
  async pingService(serviceId: string): Promise<ServiceNodeDto> {
    switch (serviceId) {
      case 'srv-4':
      case 'srv-postgres':
        return this.checkPostgresService();
      case 'srv-backend':
        return this.checkBackendService();
      case 'srv-3':
      case 'srv-storage':
        return this.checkStorageService();
      case 'srv-1':
      case 'srv-ml':
        return this.checkMlService();
      case 'srv-2':
      case 'srv-feature-store':
        return {
          id: 'srv-2',
          name: 'Online Feature Store (Feast + Redis)',
          description: 'Sub-millisecond entity state & RFM real-time aggregations (Not configured in local dev)',
          protocol: 'Redis RESP3',
          host: 'Not Configured',
          latencyMs: 0,
          status: 'Not Configured',
          uptime: 'N/A',
          error: 'Redis feature store is not configured for local environment',
        };
      default:
        throw new NotFoundException(`Unknown service ID: ${serviceId}`);
    }
  }

  private async checkPostgresService(): Promise<ServiceNodeDto> {
    const dbHealth = await this.prisma.checkDatabaseHealth();
    const pgHost = process.env.POSTGRES_HOST || 'localhost';
    const port = process.env.POSTGRES_PORT || '5433';
    const host = `${pgHost}:${port}`;

    return {
      id: 'srv-4',
      name: 'Governance Metadata DB (PostgreSQL 18)',
      description: 'Audit logs, lineage commits, and experiment metadata',
      protocol: 'PostgreSQL Wire',
      host,
      latencyMs: dbHealth.latencyMs,
      status: dbHealth.isHealthy ? 'Operational' : 'Offline',
      uptime: dbHealth.isHealthy ? '100.0%' : '0.0%',
      error: dbHealth.error,
    };
  }

  private async checkBackendService(): Promise<ServiceNodeDto> {
    const startHr = process.hrtime.bigint();
    // Measure event loop dispatch responsiveness
    await new Promise((resolve) => setImmediate(resolve));
    const diffNs = process.hrtime.bigint() - startHr;
    const latencyMs = Math.round((Number(diffNs) / 1_000_000) * 10) / 10;

    const uptimeSeconds = Math.floor(process.uptime());
    const uptimeStr = uptimeSeconds > 3600
      ? `${(uptimeSeconds / 3600).toFixed(1)} hrs`
      : `${Math.floor(uptimeSeconds / 60)} mins`;

    const port = process.env.PORT || '3001';

    return {
      id: 'srv-backend',
      name: 'Backend API Gateway (NestJS)',
      description: 'Node.js event loop & HTTP gateway runtime responsiveness (database and storage measured separately)',
      protocol: 'HTTP/REST',
      host: `localhost:${port}`,
      latencyMs: Math.max(0.1, latencyMs),
      status: 'Operational',
      uptime: `Up ${uptimeStr}`,
    };
  }

  private async checkStorageService(): Promise<ServiceNodeDto> {
    const start = Date.now();
    let isOperational = false;
    let errorMsg: string | undefined;

    const storagePath = process.env.STORAGE_PATH || path.join(process.cwd(), 'storage');
    const storageDir = path.resolve(storagePath);

    try {
      if (!fs.existsSync(storageDir)) {
        fs.mkdirSync(storageDir, { recursive: true });
      }
      // Real write and read verification on configured storage location
      const probeName = `.storage_probe_${Date.now()}`;
      const testFile = path.join(storageDir, probeName);
      fs.writeFileSync(testFile, 'probe_test', 'utf-8');
      const readBack = fs.readFileSync(testFile, 'utf-8');
      fs.unlinkSync(testFile);
      if (readBack === 'probe_test') {
        isOperational = true;
      } else {
        errorMsg = 'Read verification mismatch';
      }
    } catch (err) {
      isOperational = false;
      errorMsg = err instanceof Error ? err.message : 'Filesystem error';
    }

    const latencyMs = Math.max(0.1, Date.now() - start);
    const displayHost = path.relative(process.cwd(), storageDir) || 'storage';

    return {
      id: 'srv-3',
      name: 'Artifact Storage Lake (Local FS)',
      description: 'Versioned immutable model binaries & Parquet datasets storage',
      protocol: 'Local Filesystem / POSIX',
      host: displayHost,
      latencyMs: isOperational ? latencyMs : 0,
      status: isOperational ? 'Operational' : 'Degraded',
      uptime: isOperational ? '100.0%' : '0.0%',
      error: errorMsg,
    };
  }

  private async checkMlService(): Promise<ServiceNodeDto> {
    const mlUrl = process.env.ML_SERVICE_URL;

    // If an explicit ML URL is provided, probe it
    if (mlUrl) {
      const start = Date.now();
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 1000);
        const resp = await fetch(`${mlUrl}/health`, {
          signal: controller.signal,
        });
        clearTimeout(timeoutId);

        const latencyMs = Date.now() - start;
        if (resp.ok) {
          return {
            id: 'srv-1',
            name: 'Inference Gateway (Python ML Service)',
            description: 'Classical ML model serving & churn prediction API',
            protocol: 'HTTP/REST',
            host: mlUrl,
            latencyMs,
            status: 'Operational',
            uptime: '100.0%',
          };
        }
      } catch (err) {
        return {
          id: 'srv-1',
          name: 'Inference Gateway (Python ML Service)',
          description: 'Configured ML inference gateway unreachable',
          protocol: 'HTTP/REST',
          host: mlUrl,
          latencyMs: 0,
          status: 'Offline',
          uptime: '0.0%',
          error: err instanceof Error ? err.message : 'ML service unreachable',
        };
      }
    }

    // Default state: ML service URL is not configured
    return {
      id: 'srv-1',
      name: 'Inference Gateway (Python ML Service)',
      description: 'ML service is not configured',
      protocol: 'HTTP/REST',
      host: mlUrl || 'Not Configured',
      latencyMs: 0,
      status: 'Not Configured',
      uptime: 'N/A',
      error: 'Python ML service is not configured',
    };
  }
}
