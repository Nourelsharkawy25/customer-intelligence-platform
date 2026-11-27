import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/filters/http-exception.filter';

describe('Datasets Metadata API (e2e)', () => {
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

  describe('GET /api/datasets', () => {
    it('should return registered datasets with status REGISTERED and no fabricated stats', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/datasets')
        .expect(200);

      expect(Array.isArray(response.body)).toBe(true);
      expect(response.body.length).toBeGreaterThanOrEqual(2);

      const keys = response.body.map((d: any) => d.key);
      expect(keys).toContain('uci-online-retail');
      expect(keys).toContain('ibm-telco-churn');

      // Verify each dataset adheres to pre-notebook metadata contract
      for (const dataset of response.body) {
        expect(dataset).toHaveProperty('id');
        expect(dataset).toHaveProperty('key');
        expect(dataset).toHaveProperty('name');
        expect(dataset).toHaveProperty('pipeline');
        expect(dataset).toHaveProperty('purpose');
        expect(dataset).toHaveProperty('status', 'REGISTERED');
        expect(dataset).toHaveProperty('createdAt');
        expect(dataset).toHaveProperty('updatedAt');

        // Confirm absence of fabricated counts / metrics
        expect(dataset.rowCount).toBeUndefined();
        expect(dataset.columnCount).toBeUndefined();
        expect(dataset.accuracy).toBeUndefined();
        expect(dataset.rocAuc).toBeUndefined();
      }
    });

    it('should keep retail and churn pipelines strictly distinct', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/datasets')
        .expect(200);

      const retail = response.body.find((d: any) => d.key === 'uci-online-retail');
      const churn = response.body.find((d: any) => d.key === 'ibm-telco-churn');

      expect(retail.pipeline).toBe('retail-segmentation');
      expect(churn.pipeline).toBe('churn-prediction');
      expect(retail.id).not.toBe(churn.id);
    });
  });

  describe('GET /api/datasets/:keyOrId', () => {
    it('should retrieve UCI Retail metadata by key', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/datasets/uci-online-retail')
        .expect(200);

      expect(response.body.key).toBe('uci-online-retail');
      expect(response.body.name).toBe('UCI Online Retail');
      expect(response.body.pipeline).toBe('retail-segmentation');
      expect(response.body.status).toBe('REGISTERED');
      expect(response.body.sourceUrl).toContain('archive.ics.uci.edu');
    });

    it('should retrieve IBM Telco Churn metadata by key', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/datasets/ibm-telco-churn')
        .expect(200);

      expect(response.body.key).toBe('ibm-telco-churn');
      expect(response.body.name).toBe('IBM Telco Customer Churn');
      expect(response.body.pipeline).toBe('churn-prediction');
      expect(response.body.status).toBe('REGISTERED');
      expect(response.body.sourceUrl).toContain('ibm.com');
    });

    it('should return 404 for unknown dataset key or id', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/datasets/unknown-pipeline-dataset')
        .expect(404);

      expect(response.body.statusCode).toBe(404);
      expect(response.body.message).toContain('Dataset not found');
    });
  });
});
