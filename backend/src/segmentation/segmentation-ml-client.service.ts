import {
  BadGatewayException,
  Injectable,
  Logger,
  PayloadTooLargeException,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  SEGMENTATION_MODEL_INFO_TIMEOUT_MS,
  SEGMENTATION_PREDICT_TIMEOUT_MS,
} from './segmentation.constants';

/** One cluster definition inside the model-info response. Other fields are kept untouched. */
export interface SegmentationClusterInfo {
  cluster: number;
  label: string;
  [key: string]: unknown;
}

/** GET /segmentation/model-info. Only `clusters` is relied upon; everything else is passed through. */
export interface SegmentationModelInfo {
  clusters?: SegmentationClusterInfo[];
  [key: string]: unknown;
}

export interface SegmentationSkippedRow {
  row: number;
  customer_id: string | null;
  reason: string;
}

export interface SegmentationClusterCount {
  cluster: number;
  label: string;
  customers: number;
  percentage: number;
}

export interface SegmentationPrediction {
  customer_id: string;
  cluster: number;
  cluster_label: string;
  recency_days: number;
  frequency: number;
  monetary: number;
  tenure_days: number;
  country?: string;
}

/** POST /segmentation/predict/csv */
export interface SegmentationPredictResponse {
  model_name: string;
  input_type: string;
  snapshot_date: string | null;
  rows_read: number;
  customers_scored: number;
  customers_skipped: number;
  skipped: SegmentationSkippedRow[];
  skipped_truncated: boolean;
  warnings: string[];
  cleaning: Record<string, number> | null;
  cluster_counts: SegmentationClusterCount[];
  predictions: SegmentationPrediction[];
}

/**
 * HTTP client for the FastAPI segmentation endpoints.
 * Separate from MlClientService on purpose: it needs a much longer timeout for large CSV files
 * and must not change the behaviour of the churn client.
 */
@Injectable()
export class SegmentationMlClientService {
  private readonly logger = new Logger(SegmentationMlClientService.name);

  constructor(private readonly configService: ConfigService) {}

  getBaseUrl(): string {
    return (
      this.configService.get<string>('ML_SERVICE_URL') ||
      process.env.ML_SERVICE_URL ||
      'http://localhost:8000'
    );
  }

  async getModelInfo(): Promise<SegmentationModelInfo> {
    const response = await this.request(
      '/segmentation/model-info',
      { method: 'GET' },
      SEGMENTATION_MODEL_INFO_TIMEOUT_MS,
    );
    return this.readJson<SegmentationModelInfo>(response);
  }

  /**
   * Sends the CSV bytes as the raw request body (Content-Type: text/csv).
   * `snapshotDate` (YYYY-MM-DD) only applies to raw transaction files.
   */
  async predictCsv(csv: Buffer, snapshotDate?: string): Promise<SegmentationPredictResponse> {
    const query = snapshotDate ? `?snapshot_date=${encodeURIComponent(snapshotDate)}` : '';
    const response = await this.request(
      `/segmentation/predict/csv${query}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'text/csv' },
        body: csv as unknown as BodyInit,
      },
      SEGMENTATION_PREDICT_TIMEOUT_MS,
    );
    return this.readJson<SegmentationPredictResponse>(response);
  }

  private async readJson<T>(response: Response): Promise<T> {
    try {
      return (await response.json()) as T;
    } catch {
      this.logger.error('Segmentation service returned a response that is not valid JSON.');
      throw new BadGatewayException({
        message: 'Segmentation service returned an unreadable response',
      });
    }
  }

  private async request(path: string, options: RequestInit, timeoutMs: number): Promise<Response> {
    const url = `${this.getBaseUrl()}${path}`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, { ...options, signal: controller.signal });
      if (!response.ok) {
        throw await this.toHttpException(url, response);
      }
      return response;
    } catch (err: any) {
      if (
        err instanceof UnprocessableEntityException ||
        err instanceof ServiceUnavailableException ||
        err instanceof BadGatewayException ||
        err instanceof PayloadTooLargeException
      ) {
        throw err;
      }

      const timedOut = err?.name === 'AbortError' || err?.name === 'TimeoutError';
      // Full details stay in the server log; the client only gets a short reason.
      this.logger.error(
        timedOut
          ? `Segmentation request to ${url} timed out after ${timeoutMs}ms`
          : `Unable to reach segmentation service at ${url}: ${err?.message}`,
      );
      throw new ServiceUnavailableException({
        message: 'Segmentation service is unreachable',
        error: timedOut
          ? `The request timed out after ${Math.round(timeoutMs / 1000)} seconds`
          : 'Could not connect to the AI service',
      });
    } finally {
      clearTimeout(timeoutId);
    }
  }

  /** Keeps the AI service's own error message and details (FastAPI uses `detail`). */
  private async toHttpException(url: string, response: Response) {
    let body: any;
    try {
      body = await response.json();
    } catch {
      body = null;
    }
    const detail = body?.detail ?? body;
    const detailMessage =
      typeof detail === 'string'
        ? detail
        : typeof detail?.message === 'string'
          ? detail.message
          : undefined;
    const detailErrors = typeof detail === 'object' && detail !== null ? (detail.errors ?? detail) : undefined;

    this.logger.warn(
      `Segmentation request to ${url} failed with status ${response.status}: ${JSON.stringify(detail)}`,
    );

    if (response.status === 422) {
      return new UnprocessableEntityException({
        message: detailMessage ?? 'The segmentation service rejected the input',
        error: detailErrors ?? null,
      });
    }
    if (response.status === 413) {
      return new PayloadTooLargeException(detailMessage ?? 'File is too large for the segmentation service');
    }
    if (response.status === 503) {
      return new ServiceUnavailableException({
        message: detailMessage ?? 'Segmentation model is unavailable',
        error: null,
      });
    }
    return new BadGatewayException({
      message: `Segmentation service returned unexpected status ${response.status}`,
      error: detailMessage ?? null,
    });
  }
}
