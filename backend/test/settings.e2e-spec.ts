import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/filters/http-exception.filter';

describe('Settings & Services API (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('GET /api/settings', () => {
    it('should return platform preferences with default values', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/settings')
        .expect(200);

      expect(response.body).toHaveProperty('minRocAucThreshold');
      expect(response.body).toHaveProperty('trainSplit');
      expect(response.body).toHaveProperty('randomSeed');
      expect(response.body).toHaveProperty('imputationPolicy');
      expect(response.body).toHaveProperty('maxBatchUploadMB');
      expect(typeof response.body.randomSeed).toBe('number');
      expect(typeof response.body.trainSplit).toBe('number');
    });
  });

  describe('PUT /api/settings', () => {
    it('should update and persist valid settings', async () => {
      const updatePayload = {
        minRocAucThreshold: 0.92,
        trainSplit: 75,
        randomSeed: 99,
        imputationPolicy: 'mean',
        maxBatchUploadMB: 300,
        driftAlerts: false,
      };

      const putRes = await request(app.getHttpServer())
        .put('/api/settings')
        .send(updatePayload)
        .expect(200);

      expect(putRes.body).toHaveProperty('minRocAucThreshold', 0.92);
      expect(putRes.body).toHaveProperty('trainSplit', 75);
      expect(putRes.body).toHaveProperty('randomSeed', 99);
      expect(putRes.body).toHaveProperty('imputationPolicy', 'mean');
      expect(putRes.body).toHaveProperty('maxBatchUploadMB', 300);
      expect(putRes.body).toHaveProperty('driftAlerts', false);
      expect(putRes.body).toHaveProperty('isPersisted', true);
      expect(putRes.body).toHaveProperty('updatedAt');

      // Verify that a subsequent GET returns the persisted values
      const getRes = await request(app.getHttpServer())
        .get('/api/settings')
        .expect(200);

      expect(getRes.body.randomSeed).toBe(99);
      expect(getRes.body.trainSplit).toBe(75);
      expect(getRes.body.minRocAucThreshold).toBe(0.92);
      expect(getRes.body.imputationPolicy).toBe('mean');
    });

    it('should support partial updates and preserve existing settings', async () => {
      // Send a partial update changing only minRocAucThreshold
      const partialPayload = {
        minRocAucThreshold: 0.94,
      };

      const putRes = await request(app.getHttpServer())
        .put('/api/settings')
        .send(partialPayload)
        .expect(200);

      expect(putRes.body.minRocAucThreshold).toBe(0.94);
      // Preserves previously set fields
      expect(putRes.body.trainSplit).toBe(75);
      expect(putRes.body.randomSeed).toBe(99);
      expect(putRes.body.imputationPolicy).toBe('mean');
      expect(putRes.body.maxBatchUploadMB).toBe(300);

      // Verify GET returns preserved merged state
      const getRes = await request(app.getHttpServer())
        .get('/api/settings')
        .expect(200);

      expect(getRes.body.minRocAucThreshold).toBe(0.94);
      expect(getRes.body.trainSplit).toBe(75);
      expect(getRes.body.randomSeed).toBe(99);
    });

    it('should reject invalid setting values with 400 Bad Request', async () => {
      const invalidPayload = {
        minRocAucThreshold: 1.5, // Exceeds UI max 0.96
        trainSplit: 85,          // Not in supported set [70, 75, 80]
        imputationPolicy: 'magic', // Not allowed
      };

      const response = await request(app.getHttpServer())
        .put('/api/settings')
        .send(invalidPayload)
        .expect(400);

      expect(response.body).toHaveProperty('statusCode', 400);
      expect(response.body).toHaveProperty('message');
    });

    it('should reject trainSplit not in the UI options (70, 75, 80)', async () => {
      const response = await request(app.getHttpServer())
        .put('/api/settings')
        .send({ trainSplit: 65 })
        .expect(400);

      expect(response.body.message).toContain(
        'trainSplit must be one of the supported values: 70, 75, 80',
      );
    });

    it('should reject non-whitelisted unexpected properties with 400 Bad Request', async () => {
      const forbiddenPayload = {
        maliciousKey: 'drop_database',
      };

      const response = await request(app.getHttpServer())
        .put('/api/settings')
        .send(forbiddenPayload)
        .expect(400);

      expect(response.body).toHaveProperty('statusCode', 400);
    });

    it('should persist settings across backend app restarts (stop -> start -> GET)', async () => {
      // 1. Save specific settings
      await request(app.getHttpServer())
        .put('/api/settings')
        .send({
          randomSeed: 777,
          trainSplit: 70,
          minRocAucThreshold: 0.88,
          imputationPolicy: 'knn',
        })
        .expect(200);

      // 2. Shut down the backend application completely
      await app.close();

      // 3. Start a completely fresh application instance simulating a full restart
      const freshFixture = await Test.createTestingModule({
        imports: [AppModule],
      }).compile();
      app = freshFixture.createNestApplication();
      app.setGlobalPrefix('api');
      app.useGlobalFilters(new AllExceptionsFilter());
      await app.init();

      // 4. Retrieve settings from the new instance directly from PostgreSQL
      const getRes = await request(app.getHttpServer())
        .get('/api/settings')
        .expect(200);

      expect(getRes.body.randomSeed).toBe(777);
      expect(getRes.body.trainSplit).toBe(70);
      expect(getRes.body.minRocAucThreshold).toBe(0.88);
      expect(getRes.body.imputationPolicy).toBe('knn');
      expect(getRes.body.isPersisted).toBe(true);
    });
  });

  describe('GET /api/services', () => {
    it('should return real measured service nodes', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/services')
        .expect(200);

      expect(Array.isArray(response.body)).toBe(true);
      expect(response.body.length).toBeGreaterThanOrEqual(4);

      const serviceIds = response.body.map((s: any) => s.id);
      expect(serviceIds).toContain('srv-backend');
      expect(serviceIds).toContain('srv-4'); // Postgres
      expect(serviceIds).toContain('srv-3'); // Storage
      expect(serviceIds).toContain('srv-1'); // ML

      const mlService = response.body.find((s: any) => s.id === 'srv-1');
      expect(mlService.status).toBe('Not Configured');
      expect(mlService.latencyMs).toBe(0);
      expect(mlService.uptime).toBe('N/A');

      const storageService = response.body.find((s: any) => s.id === 'srv-3');
      expect(storageService.status).toBe('Operational');
      expect(storageService.latencyMs).toBeGreaterThan(0);
    });
  });

  describe('POST /api/services/:id/ping', () => {
    it('should execute real on-demand ping for backend service', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/services/srv-backend/ping')
        .expect(201);

      expect(response.body).toHaveProperty('id', 'srv-backend');
      expect(response.body).toHaveProperty('status', 'Operational');
      expect(typeof response.body.latencyMs).toBe('number');
      expect(response.body.latencyMs).toBeGreaterThan(0);
    });

    it('should execute real on-demand ping for PostgreSQL database', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/services/srv-4/ping')
        .expect(201);

      expect(response.body).toHaveProperty('id', 'srv-4');
      expect(response.body).toHaveProperty('status', 'Operational');
      expect(typeof response.body.latencyMs).toBe('number');
    });

    it('should report ML service as Not Configured when pinged', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/services/srv-1/ping')
        .expect(201);

      expect(response.body).toHaveProperty('id', 'srv-1');
      expect(response.body.status).toBe('Not Configured');
      expect(response.body.latencyMs).toBe(0);
      expect(response.body.uptime).toBe('N/A');
    });

    it('should report Feast as Not Configured when pinged', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/services/srv-2/ping')
        .expect(201);

      expect(response.body).toHaveProperty('id', 'srv-2');
      expect(response.body.status).toBe('Not Configured');
      expect(response.body.latencyMs).toBe(0);
      expect(response.body.uptime).toBe('N/A');
    });

    it('should return 404 for unknown service ID', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/services/unknown-service-999/ping')
        .expect(404);

      expect(response.body).toHaveProperty('statusCode', 404);
    });
  });
});
