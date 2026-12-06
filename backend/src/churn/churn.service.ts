import { Injectable, Logger } from '@nestjs/common';
import {
  MlClientService,
  ChurnPredictionResult,
  BatchPredictionResponse,
  ChurnExplanationResult,
} from '../ml-client/ml-client.service';
import { CustomerRecordDto, BatchPredictDto } from './dto/churn-prediction.dto';
import { PrismaService } from '../prisma/prisma.service';

export interface ChurnHistoryItem {
  id: string;
  modelVersion: string;
  inputRecord: Record<string, any>;
  prediction: number;
  predictionLabel: string;
  churnProbability: number;
  retentionProbability: number;
  message: string;
  createdAt: string;
}

@Injectable()
export class ChurnService {
  private readonly logger = new Logger(ChurnService.name);

  constructor(
    private readonly mlClient: MlClientService,
    private readonly prisma: PrismaService,
  ) {}

  /**
   * Prepares and normalizes record ensuring all 12 model features exist as strict numbers
   */
  public prepareRecord(dto: CustomerRecordDto): Record<string, any> {
    const tenure = Number(dto.Tenure);
    const usage = Number(dto['Usage Frequency']);
    const totalSpend = Number(dto['Total Spend']);
    const supportCalls = Number(dto['Support Calls']);

    const spendPerTenure =
      dto.Spend_Per_Tenure !== undefined && dto.Spend_Per_Tenure !== null
        ? Number(dto.Spend_Per_Tenure)
        : totalSpend / (tenure > 0 ? tenure : 1);

    const callsPerUsage =
      dto.Support_Calls_Per_Usage !== undefined && dto.Support_Calls_Per_Usage !== null
        ? Number(dto.Support_Calls_Per_Usage)
        : supportCalls / (usage > 0 ? usage : 1);

    return {
      Age: Number(dto.Age),
      Gender: String(dto.Gender),
      Tenure: tenure,
      'Usage Frequency': usage,
      'Support Calls': supportCalls,
      'Payment Delay': Number(dto['Payment Delay']),
      'Subscription Type': String(dto['Subscription Type']),
      'Contract Length': String(dto['Contract Length']),
      'Total Spend': totalSpend,
      'Last Interaction': Number(dto['Last Interaction']),
      Spend_Per_Tenure: Number(spendPerTenure),
      Support_Calls_Per_Usage: Number(callsPerUsage),
    };
  }

  /**
   * Single customer churn risk prediction
   */
  async predictSingle(dto: CustomerRecordDto): Promise<ChurnPredictionResult> {
    const record = this.prepareRecord(dto);
    const result = await this.mlClient.predictSingle(record);

    // Persist prediction to history
    await this.persistPrediction(result, record);

    return result;
  }

  /**
   * Generates single customer SHAP explanation
   */
  async explainSingle(dto: CustomerRecordDto): Promise<ChurnExplanationResult> {
    const record = this.prepareRecord(dto);
    return this.mlClient.explainPrediction(record);
  }

  /**
   * Batch churn risk prediction
   */
  async predictBatch(dto: BatchPredictDto): Promise<BatchPredictionResponse> {
    const records = dto.records.map((r) => this.prepareRecord(r));
    const result = await this.mlClient.predictBatch(records);
    const predictions = result.predictions ?? [];

    // Persist predictions to history (non-blocking)
    if (predictions.length > 0) {
      await this.persistBatchPredictions(predictions, records);
    }

    const totalRecords = predictions.length;
    const churnCount = predictions.filter((p) => p.prediction === 1).length;
    const retentionCount = predictions.filter((p) => p.prediction === 0).length;
    const avgChurnProb =
      totalRecords > 0
        ? predictions.reduce((sum, p) => sum + p.churn_probability, 0) / totalRecords
        : 0;

    return {
      count: result.count ?? totalRecords,
      total_records: totalRecords,
      churn_count: churnCount,
      retention_count: retentionCount,
      average_churn_probability: Number(avgChurnProb.toFixed(6)),
      model_name: 'Gradient Boosting(Tuned)',
      timestamp: new Date().toISOString(),
      predictions,
    };
  }

  private async persistBatchPredictions(
    predictions: ChurnPredictionResult[],
    records: Record<string, any>[],
  ): Promise<void> {
    try {
      const predictionRun = this.prisma?.predictionRun as any;
      if (typeof predictionRun?.createMany === 'function') {
        await predictionRun.createMany({
          data: predictions.map((pred, i) => ({
            modelVersion: 'gradient-boosting-v1',
            inputRecord: records[i] as any,
            prediction: pred.prediction,
            predictionLabel: pred.prediction_label,
            churnProbability: pred.churn_probability,
            retentionProbability: pred.retention_probability,
            message: pred.message,
          })),
        });
        return;
      }

      for (let i = 0; i < predictions.length; i++) {
        await this.persistPrediction(predictions[i], records[i]);
      }
    } catch (error) {
      this.logger.warn(
        `Failed to persist batch predictions to history: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  /**
   * Persist prediction to database history
   */
  private async persistPrediction(
    result: ChurnPredictionResult,
    inputRecord: Record<string, any>,
  ): Promise<void> {
    try {
      await this.prisma.predictionRun.create({
        data: {
          modelVersion: 'gradient-boosting-v1',
          inputRecord: inputRecord as any,
          prediction: result.prediction,
          predictionLabel: result.prediction_label,
          churnProbability: result.churn_probability,
          retentionProbability: result.retention_probability,
          message: result.message,
        },
      });
    } catch (error) {
      this.logger.warn(`Failed to persist prediction to history: ${error instanceof Error ? error.message : String(error)}`);
      // Don't throw - history persistence is non-blocking
    }
  }

  /**
   * Get churn prediction history
   */
  async getHistory(limit: number = 50, offset: number = 0): Promise<ChurnHistoryItem[]> {
    const runs = await this.prisma.predictionRun.findMany({
      take: limit,
      skip: offset,
      orderBy: { createdAt: 'desc' },
    });

    return runs.map((run) => ({
      id: run.id,
      modelVersion: run.modelVersion,
      inputRecord: run.inputRecord as Record<string, any>,
      prediction: run.prediction,
      predictionLabel: run.predictionLabel,
      churnProbability: run.churnProbability,
      retentionProbability: run.retentionProbability,
      message: run.message,
      createdAt: run.createdAt.toISOString(),
    }));
  }
}
