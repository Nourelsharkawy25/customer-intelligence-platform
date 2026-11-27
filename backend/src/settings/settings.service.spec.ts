import { Test, TestingModule } from '@nestjs/testing';
import { SettingsService, DEFAULT_PREFERENCES } from './settings.service';
import { PrismaService } from '../prisma/prisma.service';
import { NotFoundException } from '@nestjs/common';

describe('SettingsService', () => {
  let service: SettingsService;
  let mockPrisma: {
    platformSetting: {
      findUnique: jest.Mock;
      upsert: jest.Mock;
    };
    $queryRaw: jest.Mock;
  };

  beforeEach(async () => {
    mockPrisma = {
      platformSetting: {
        findUnique: jest.fn(),
        upsert: jest.fn(),
      },
      $queryRaw: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SettingsService,
        {
          provide: PrismaService,
          useValue: mockPrisma,
        },
      ],
    }).compile();

    service = module.get<SettingsService>(SettingsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('getSettings', () => {
    it('should return default preferences if no DB record exists', async () => {
      mockPrisma.platformSetting.findUnique.mockResolvedValue(null);

      const result = await service.getSettings();
      expect(result).toEqual(DEFAULT_PREFERENCES);
      expect(result.isPersisted).toBe(false);
    });

    it('should return saved preferences from DB record', async () => {
      const dbRecord = {
        key: 'platform_preferences',
        valueJson: {
          minRocAucThreshold: 0.93,
          trainSplit: 75,
          randomSeed: 99,
          autoCanaryRamp: false,
          treeShapFastPath: true,
          driftAlerts: true,
          imputationPolicy: 'mean',
          maxBatchUploadMB: 300,
          autoCastNumerics: true,
        },
        updatedAt: new Date('2026-10-19T12:00:00Z'),
      };
      mockPrisma.platformSetting.findUnique.mockResolvedValue(dbRecord);

      const result = await service.getSettings();
      expect(result.minRocAucThreshold).toBe(0.93);
      expect(result.trainSplit).toBe(75);
      expect(result.isPersisted).toBe(true);
      expect(result.updatedAt).toBe(dbRecord.updatedAt.toISOString());
    });

    it('should throw error if database query fails', async () => {
      mockPrisma.platformSetting.findUnique.mockRejectedValue(
        new Error('Database connection lost'),
      );

      await expect(service.getSettings()).rejects.toThrow(
        'Database connection lost',
      );
    });
  });

  describe('updateSettings', () => {
    it('should upsert merged preferences into DB', async () => {
      mockPrisma.platformSetting.findUnique.mockResolvedValue(null);
      mockPrisma.platformSetting.upsert.mockResolvedValue({
        key: 'platform_preferences',
        valueJson: {
          ...DEFAULT_PREFERENCES,
          minRocAucThreshold: 0.95,
        },
        updatedAt: new Date(),
      });

      const result = await service.updateSettings({ minRocAucThreshold: 0.95 });
      expect(mockPrisma.platformSetting.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { key: 'platform_preferences' },
          create: expect.objectContaining({
            valueJson: expect.objectContaining({ minRocAucThreshold: 0.95 }),
          }),
        }),
      );
      expect(result.isPersisted).toBe(true);
      expect(result.minRocAucThreshold).toBe(0.95);
    });
  });

  describe('pingService', () => {
    it('should throw NotFoundException for unknown service ID', async () => {
      await expect(service.pingService('unknown-srv')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should successfully ping storage service', async () => {
      const node = await service.pingService('srv-3');
      expect(node.id).toBe('srv-3');
      expect(node.status).toBe('Operational');
      expect(node.latencyMs).toBeGreaterThanOrEqual(0);
    });

    it('should report ML service as Not Configured when ML_SERVICE_URL is not set', async () => {
      const origUrl = process.env.ML_SERVICE_URL;
      delete process.env.ML_SERVICE_URL;
      try {
        const node = await service.pingService('srv-1');
        expect(node.id).toBe('srv-1');
        expect(node.status).toBe('Not Configured');
        expect(node.latencyMs).toBe(0);
        expect(node.uptime).toBe('N/A');
      } finally {
        if (origUrl !== undefined) {
          process.env.ML_SERVICE_URL = origUrl;
        }
      }
    });

    it('should report ML service as Offline when ML_SERVICE_URL is unreachable', async () => {
      const origUrl = process.env.ML_SERVICE_URL;
      process.env.ML_SERVICE_URL = 'http://127.0.0.1:59999';
      try {
        const node = await service.pingService('srv-1');
        expect(node.id).toBe('srv-1');
        expect(node.status).toBe('Offline');
        expect(node.latencyMs).toBe(0);
        expect(node.uptime).toBe('0.0%');
      } finally {
        if (origUrl !== undefined) {
          process.env.ML_SERVICE_URL = origUrl;
        } else {
          delete process.env.ML_SERVICE_URL;
        }
      }
    });

    it('should report Feast Redis service as Not Configured in local environment', async () => {
      const node = await service.pingService('srv-2');
      expect(node.id).toBe('srv-2');
      expect(node.status).toBe('Not Configured');
      expect(node.latencyMs).toBe(0);
      expect(node.uptime).toBe('N/A');
    });
  });
});
