import { INestApplication, Logger, UnprocessableEntityException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { AllExceptionsFilter } from '../common/filters/http-exception.filter';
import { PrismaService } from '../prisma/prisma.service';
import { SegmentationController } from './segmentation.controller';
import { SegmentationMlClientService } from './segmentation-ml-client.service';
import { SegmentationService } from './segmentation.service';

/**
 * HTTP-level tests: real controller, real service and the real exception filter, with the database
 * and the AI service mocked. Checks routes, multipart upload handling, validation and error shapes.
 */
describe('SegmentationController (HTTP)', () => {
  let app: INestApplication;
  let tx: any;
  let prisma: any;
  let ml: { getModelInfo: jest.Mock; predictCsv: jest.Mock };

  const aiResult = {
    model_name: 'KMeans',
    input_type: 'transactions',
    snapshot_date: '2011-09-01',
    rows_read: 3,
    customers_scored: 1,
    customers_skipped: 0,
    skipped: [],
    skipped_truncated: false,
    warnings: [],
    cleaning: { rows_read: 3 },
    cluster_counts: [{ cluster: 1, label: 'Loyal high-value', customers: 1, percentage: 100 }],
    predictions: [
      {
        customer_id: '12347',
        cluster: 1,
        cluster_label: 'Loyal high-value',
        recency_days: 3,
        frequency: 5,
        monetary: 900,
        tenure_days: 200,
        country: 'Iceland',
      },
    ],
  };

  const savedRun = {
    id: 'run-9',
    modelName: 'KMeans',
    inputType: 'transactions',
    sourceFilename: 'sales.csv',
    snapshotDate: new Date('2011-09-01T00:00:00Z'),
    rowsRead: 3,
    customersScored: 1,
    customersSkipped: 0,
    skipped: [],
    skippedTruncated: false,
    warnings: [],
    cleaning: { rows_read: 3 },
    clusterCounts: aiResult.cluster_counts,
    createdAt: new Date('2026-12-07T10:00:00Z'),
  };

  beforeAll(() => {
    // The exception filter logs every error; keep test output readable.
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  afterAll(() => {
    jest.restoreAllMocks();
  });

  beforeEach(async () => {
    tx = {
      segmentationRun: { create: jest.fn().mockResolvedValue(savedRun) },
      customerSegment: { createMany: jest.fn().mockResolvedValue({ count: 1 }) },
    };
    prisma = {
      segmentationRun: { findMany: jest.fn().mockResolvedValue([]), findUnique: jest.fn(), count: jest.fn().mockResolvedValue(0) },
      segmentationCluster: { findMany: jest.fn().mockResolvedValue([]), upsert: jest.fn() },
      customerSegment: {
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
        groupBy: jest.fn().mockResolvedValue([]),
      },
      $transaction: jest.fn(async (arg: any) => (typeof arg === 'function' ? arg(tx) : Promise.all(arg))),
    };
    ml = {
      getModelInfo: jest.fn().mockResolvedValue({ clusters: [{ cluster: 1, label: 'Loyal high-value' }] }),
      predictCsv: jest.fn().mockResolvedValue(aiResult),
    };

    const moduleRef = await Test.createTestingModule({
      controllers: [SegmentationController],
      providers: [
        SegmentationService,
        { provide: PrismaService, useValue: prisma },
        { provide: SegmentationMlClientService, useValue: ml },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  const csv = Buffer.from('InvoiceNo,StockCode,Description,Quantity,InvoiceDate,UnitPrice,CustomerID,Country\n');

  describe('POST /api/segmentation/predict/upload', () => {
    it('accepts a multipart CSV with snapshot_date, forwards it and saves the run', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/segmentation/predict/upload')
        .field('snapshot_date', '2011-09-01')
        .attach('file', csv, { filename: 'sales.csv', contentType: 'text/csv' });

      expect(res.status).toBe(201);
      expect(ml.predictCsv).toHaveBeenCalledTimes(1);
      const [sentBuffer, sentDate] = ml.predictCsv.mock.calls[0];
      expect(Buffer.compare(sentBuffer, csv)).toBe(0);
      expect(sentDate).toBe('2011-09-01');
      expect(tx.customerSegment.createMany).toHaveBeenCalledTimes(1);
      expect(res.body.run).toMatchObject({ id: 'run-9', sourceFilename: 'sales.csv', snapshotDate: '2011-09-01' });
      expect(res.body.counts.customersScored).toBe(1);
      expect(res.body.cleaning).toEqual({ rows_read: 3 });
    });

    it('works without snapshot_date', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/segmentation/predict/upload')
        .attach('file', csv, { filename: 'features.csv', contentType: 'text/csv' });
      expect(res.status).toBe(201);
      expect(ml.predictCsv.mock.calls[0][1]).toBeUndefined();
    });

    it('returns 400 when no file is sent', async () => {
      const res = await request(app.getHttpServer()).post('/api/segmentation/predict/upload').field('snapshot_date', '2011-09-01');
      expect(res.status).toBe(400);
      expect(res.body.message).toContain('No file provided');
      expect(ml.predictCsv).not.toHaveBeenCalled();
    });

    it('returns 400 for a file that is not a .csv', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/segmentation/predict/upload')
        .attach('file', Buffer.from('x'), { filename: 'sales.xlsx' });
      expect(res.status).toBe(400);
      expect(ml.predictCsv).not.toHaveBeenCalled();
    });

    it('returns 400 for an invalid snapshot_date format', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/segmentation/predict/upload')
        .field('snapshot_date', '01/09/2011')
        .attach('file', csv, { filename: 'sales.csv' });
      expect(res.status).toBe(400);
      expect(JSON.stringify(res.body.message)).toContain('snapshot_date');
      expect(ml.predictCsv).not.toHaveBeenCalled();
    });

    it('passes AI validation errors through with their details and saves nothing', async () => {
      ml.predictCsv.mockRejectedValue(
        new UnprocessableEntityException({
          message: 'The file matches neither accepted format.',
          error: [{ field: 'customer feature file', message: 'missing columns: Monetary' }],
        }),
      );
      const res = await request(app.getHttpServer())
        .post('/api/segmentation/predict/upload')
        .attach('file', csv, { filename: 'bad.csv' });

      expect(res.status).toBe(422);
      expect(res.body.message).toBe('The file matches neither accepted format.');
      expect(res.body.error[0].message).toContain('Monetary');
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
  });

  describe('GET endpoints', () => {
    it('GET /runs parses page and limit and rejects invalid values', async () => {
      const ok = await request(app.getHttpServer()).get('/api/segmentation/runs?page=2&limit=5');
      expect(ok.status).toBe(200);
      expect(prisma.segmentationRun.findMany).toHaveBeenCalledWith(expect.objectContaining({ skip: 5, take: 5 }));
      expect(ok.body.meta).toMatchObject({ page: 2, limit: 5 });

      expect((await request(app.getHttpServer()).get('/api/segmentation/runs?page=0')).status).toBe(400);
      expect((await request(app.getHttpServer()).get('/api/segmentation/runs?limit=1000')).status).toBe(400);
      expect((await request(app.getHttpServer()).get('/api/segmentation/runs?page=abc')).status).toBe(400);
    });

    it('GET /runs/:id/summary returns 404 for an unknown run', async () => {
      prisma.segmentationRun.findUnique.mockResolvedValue(null);
      const res = await request(app.getHttpServer()).get('/api/segmentation/runs/nope/summary');
      expect(res.status).toBe(404);
    });

    it('GET /runs/:id/customers applies cluster and search filters and validates them', async () => {
      prisma.segmentationRun.findUnique.mockResolvedValue({ id: 'run-9' });
      const ok = await request(app.getHttpServer()).get('/api/segmentation/runs/run-9/customers?cluster=0&search=%20123%20&page=1&limit=10');
      expect(ok.status).toBe(200);
      expect(prisma.customerSegment.findMany.mock.calls[0][0].where).toEqual({
        runId: 'run-9',
        clusterNumber: 0,
        customerId: { contains: '123', mode: 'insensitive' },
      });

      expect((await request(app.getHttpServer()).get('/api/segmentation/runs/run-9/customers?cluster=abc')).status).toBe(400);
      expect((await request(app.getHttpServer()).get('/api/segmentation/runs/run-9/customers?limit=500')).status).toBe(400);

      prisma.segmentationRun.findUnique.mockResolvedValue(null);
      expect((await request(app.getHttpServer()).get('/api/segmentation/runs/zzz/customers')).status).toBe(404);
    });

    it('GET /model-info and /clusters return the AI model data', async () => {
      ml.getModelInfo.mockResolvedValue({ model_name: 'KMeans', clusters: [{ cluster: 1, label: 'Loyal high-value' }] });
      const info = await request(app.getHttpServer()).get('/api/segmentation/model-info');
      expect(info.status).toBe(200);
      expect(info.body.model_name).toBe('KMeans');

      const clusters = await request(app.getHttpServer()).get('/api/segmentation/clusters');
      expect(clusters.status).toBe(200);
      expect(clusters.body).toEqual({ source: 'model', clusters: [{ cluster: 1, label: 'Loyal high-value' }] });
    });
  });
});
