import {
  BadGatewayException,
  PayloadTooLargeException,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { SegmentationMlClientService } from './segmentation-ml-client.service';
import {
  SEGMENTATION_MODEL_INFO_TIMEOUT_MS,
  SEGMENTATION_PREDICT_TIMEOUT_MS,
} from './segmentation.constants';

const jsonResponse = (status: number, body: unknown) =>
  ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  }) as unknown as Response;

describe('SegmentationMlClientService', () => {
  let client: SegmentationMlClientService;
  let fetchMock: jest.SpyInstance;

  beforeEach(() => {
    const config = { get: jest.fn().mockReturnValue('http://ai-service:8000') } as any;
    client = new SegmentationMlClientService(config);
    fetchMock = jest.spyOn(global, 'fetch');
    jest.spyOn((client as any).logger, 'warn').mockImplementation(() => undefined);
    jest.spyOn((client as any).logger, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('reads model-info from the configured ML_SERVICE_URL', async () => {
    const info = { model_name: 'KMeans', clusters: [{ cluster: 0, label: 'A' }] };
    fetchMock.mockResolvedValue(jsonResponse(200, info));

    await expect(client.getModelInfo()).resolves.toEqual(info);
    expect(fetchMock.mock.calls[0][0]).toBe('http://ai-service:8000/segmentation/model-info');
    expect(fetchMock.mock.calls[0][1].method).toBe('GET');
  });

  it('sends the CSV bytes as text/csv and encodes snapshot_date', async () => {
    const csv = Buffer.from('InvoiceNo,StockCode\n1,2\n');
    const payload = { input_type: 'transactions', predictions: [] };
    fetchMock.mockResolvedValue(jsonResponse(200, payload));

    await expect(client.predictCsv(csv, '2011-09-01')).resolves.toEqual(payload);

    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('http://ai-service:8000/segmentation/predict/csv?snapshot_date=2011-09-01');
    expect(options.method).toBe('POST');
    expect(options.headers).toEqual({ 'Content-Type': 'text/csv' });
    expect(options.body).toBe(csv);
  });

  it('omits the query string when no snapshot date is given', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, {}));
    await client.predictCsv(Buffer.from('a'));
    expect(fetchMock.mock.calls[0][0]).toBe('http://ai-service:8000/segmentation/predict/csv');
  });

  it('uses a long timeout for predictions and a shorter one for model-info', async () => {
    const timeoutSpy = jest.spyOn(global, 'setTimeout');
    fetchMock.mockResolvedValue(jsonResponse(200, {}));

    await client.predictCsv(Buffer.from('a'));
    await client.getModelInfo();

    const delays = timeoutSpy.mock.calls.map((call) => call[1]);
    expect(delays).toContain(SEGMENTATION_PREDICT_TIMEOUT_MS);
    expect(delays).toContain(SEGMENTATION_MODEL_INFO_TIMEOUT_MS);
    expect(SEGMENTATION_PREDICT_TIMEOUT_MS).toBeGreaterThan(8000);
  });

  it('keeps the AI service message and field errors on a 422', async () => {
    const detail = {
      message: 'The file matches neither accepted format.',
      errors: [{ field: 'transaction file', message: 'missing columns: InvoiceNo' }],
    };
    fetchMock.mockResolvedValue(jsonResponse(422, { detail }));

    const error: any = await client.predictCsv(Buffer.from('a')).catch((e) => e);
    expect(error).toBeInstanceOf(UnprocessableEntityException);
    expect(error.getResponse()).toEqual({ message: detail.message, error: detail.errors });
  });

  it('handles a plain-string 422 detail', async () => {
    fetchMock.mockResolvedValue(jsonResponse(422, { detail: 'Request must contain at least one record' }));
    const error: any = await client.predictCsv(Buffer.from('a')).catch((e) => e);
    expect(error).toBeInstanceOf(UnprocessableEntityException);
    expect(error.getResponse().message).toBe('Request must contain at least one record');
  });

  it('maps 413, 503 and other statuses to meaningful HTTP errors', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(413, { detail: 'File is too large (limit 100 MB)' }));
    await expect(client.predictCsv(Buffer.from('a'))).rejects.toBeInstanceOf(PayloadTooLargeException);

    fetchMock.mockResolvedValueOnce(jsonResponse(503, { detail: 'Segmentation model is unavailable' }));
    const unavailable: any = await client.getModelInfo().catch((e) => e);
    expect(unavailable).toBeInstanceOf(ServiceUnavailableException);
    expect(unavailable.getResponse().message).toBe('Segmentation model is unavailable');

    fetchMock.mockResolvedValueOnce(jsonResponse(500, { detail: 'boom' }));
    const bad: any = await client.getModelInfo().catch((e) => e);
    expect(bad).toBeInstanceOf(BadGatewayException);
    expect(bad.getResponse().message).toContain('500');
  });

  it('reports an unreachable AI service without leaking its address', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed: connect ECONNREFUSED ai-service:8000'));
    const error: any = await client.getModelInfo().catch((e) => e);
    expect(error).toBeInstanceOf(ServiceUnavailableException);
    expect(error.getResponse().message).toBe('Segmentation service is unreachable');
    expect(JSON.stringify(error.getResponse())).not.toContain('ai-service');
  });

  it('reports a timeout', async () => {
    fetchMock.mockRejectedValue(Object.assign(new Error('aborted'), { name: 'AbortError' }));
    const error: any = await client.predictCsv(Buffer.from('a')).catch((e) => e);
    expect(error).toBeInstanceOf(ServiceUnavailableException);
    expect(error.getResponse().error).toContain('timed out');
  });

  it('rejects a success response that is not JSON', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => {
        throw new SyntaxError('Unexpected token');
      },
    } as unknown as Response);
    await expect(client.getModelInfo()).rejects.toBeInstanceOf(BadGatewayException);
  });
});
