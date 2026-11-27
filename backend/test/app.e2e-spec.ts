import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/filters/http-exception.filter';

describe('Customer Intelligence Platform API (e2e)', () => {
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

  describe('GET /api/health (Liveness Probe)', () => {
    it('should return 200 OK with service name and uptime', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/health')
        .expect(200);

      expect(response.body).toHaveProperty('status', 'ok');
      expect(response.body).toHaveProperty('service', 'customer-intelligence-backend');
      expect(response.body).toHaveProperty('uptimeSeconds');
      expect(typeof response.body.uptimeSeconds).toBe('number');
      expect(response.body).toHaveProperty('timestamp');
    });
  });

  describe('GET /api/health/ready (Readiness Probe)', () => {
    it('should return structured database status', async () => {
      const response = await request(app.getHttpServer()).get('/api/health/ready');

      // The readiness endpoint responds 200 if DB is up, or 503 if unreachable
      expect([200, 503]).toContain(response.status);

      if (response.status === 200) {
        expect(response.body).toHaveProperty('status', 'ok');
        expect(response.body.database).toHaveProperty('status', 'up');
        expect(typeof response.body.database.latencyMs).toBe('number');
      } else {
        expect(response.body).toHaveProperty('status', 'error');
        expect(response.body.database).toHaveProperty('status', 'down');
        expect(response.body.database).toHaveProperty('error');
      }
    });
  });

  describe('Centralized Error Handling', () => {
    it('should return 404 with structured JSON envelope for unknown endpoints', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/non-existent-route')
        .expect(404);

      expect(response.body).toHaveProperty('statusCode', 404);
      expect(response.body).toHaveProperty('message');
      expect(response.body).toHaveProperty('timestamp');
      expect(response.body).toHaveProperty('path', '/api/non-existent-route');
    });
  });
});
