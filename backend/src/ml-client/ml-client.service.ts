import {
  Injectable,
  Logger,
  BadGatewayException,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface ModelInfoResponse {
  model_name: string;
  project_name: string;
  number_of_features: number;
  expected_feature_names: string[];
  target_column: string;
  prediction_classes: Record<string, string>;
  evaluation_metrics: Record<string, number>;
}

export interface ChurnPredictionResult {
  prediction: number;
  prediction_label: string;
  churn_probability: number;
  retention_probability: number;
  message: string;
}

export interface BatchPredictionResponse {
  count: number;
  predictions: ChurnPredictionResult[];
}

@Injectable()
export class MlClientService {
  private readonly logger = new Logger(MlClientService.name);

  constructor(private readonly configService: ConfigService) {}

  public getBaseUrl(): string {
    return (
      this.configService.get<string>('ML_SERVICE_URL') ||
      process.env.ML_SERVICE_URL ||
      'http://localhost:8000'
    );
  }

  /**
   * Probes ML service liveness and readiness
   */
  async checkHealth(): Promise<{ status: string; model_loaded: boolean }> {
    const url = `${this.getBaseUrl()}/health`;
    const response = await this.request(url, { method: 'GET' });
    return response.json();
  }

  /**
   * Retrieves non-sensitive model metadata and metrics
   */
  async getModelInfo(): Promise<ModelInfoResponse> {
    const url = `${this.getBaseUrl()}/model-info`;
    const response = await this.request(url, { method: 'GET' });
    return response.json();
  }

  /**
   * Calls POST /predict for a single customer record
   */
  async predictSingle(record: Record<string, any>): Promise<ChurnPredictionResult> {
    const url = `${this.getBaseUrl()}/predict`;
    const response = await this.request(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(record),
    });
    return response.json();
  }

  /**
   * Calls POST /predict/batch for multiple customer records
   */
  async predictBatch(records: Record<string, any>[]): Promise<BatchPredictionResponse> {
    const url = `${this.getBaseUrl()}/predict/batch`;
    const response = await this.request(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ records }),
    });
    return response.json();
  }

  private async request(url: string, options: RequestInit): Promise<Response> {
    const controller = new AbortController();
    const timeoutMs = 8000;
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const resp = await fetch(url, {
        ...options,
        signal: controller.signal,
      });

      if (!resp.ok) {
        let errorBody: any;
        try {
          errorBody = await resp.json();
        } catch {
          errorBody = await resp.text();
        }

        this.logger.warn(
          `ML Service request to ${url} failed with status ${resp.status}: ${JSON.stringify(errorBody)}`,
        );

        if (resp.status === 422) {
          throw new UnprocessableEntityException({
            message: 'ML Service input validation failed',
            details: errorBody.detail || errorBody,
          });
        }

        if (resp.status === 503) {
          throw new ServiceUnavailableException({
            message: 'ML Service is temporarily unavailable or model is uninitialized',
            details: errorBody.detail || errorBody,
          });
        }

        throw new BadGatewayException({
          message: `ML Service returned unexpected status ${resp.status}`,
          details: errorBody,
        });
      }

      return resp;
    } catch (err: any) {
      if (
        err instanceof UnprocessableEntityException ||
        err instanceof ServiceUnavailableException ||
        err instanceof BadGatewayException
      ) {
        throw err;
      }

      const isAbort = err.name === 'AbortError';
      const errMsg = isAbort
        ? `ML Service request timed out after ${timeoutMs}ms`
        : `Unable to connect to ML Service at ${url}: ${err.message}`;

      this.logger.error(errMsg);

      throw new ServiceUnavailableException({
        message: 'ML Service is unreachable',
        error: errMsg,
      });
    } finally {
      clearTimeout(timeoutId);
    }
  }
}
