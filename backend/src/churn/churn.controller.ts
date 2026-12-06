import {
  Controller,
  Post,
  Body,
  UsePipes,
  ValidationPipe,
  HttpCode,
  HttpStatus,
  Get,
  Query,
} from '@nestjs/common';
import { ChurnService, ChurnHistoryItem } from './churn.service';
import { CustomerRecordDto, BatchPredictDto } from './dto/churn-prediction.dto';
import {
  ChurnPredictionResult,
  BatchPredictionResponse,
  ChurnExplanationResult,
} from '../ml-client/ml-client.service';

@Controller('churn')
export class ChurnController {
  constructor(private readonly churnService: ChurnService) {}

  /**
   * POST /api/churn/predict
   * Single customer churn risk prediction
   */
  @Post('predict')
  @HttpCode(HttpStatus.OK)
  @UsePipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: false,
      transform: true,
    }),
  )
  async predict(@Body() dto: CustomerRecordDto): Promise<ChurnPredictionResult> {
    return this.churnService.predictSingle(dto);
  }

  /**
   * POST /api/churn/explain
   * Single customer SHAP explainability analysis
   */
  @Post('explain')
  @HttpCode(HttpStatus.OK)
  @UsePipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: false,
      transform: true,
    }),
  )
  async explain(@Body() dto: CustomerRecordDto): Promise<ChurnExplanationResult> {
    return this.churnService.explainSingle(dto);
  }

  /**
   * POST /api/churn/predict/batch
   * Batch customer churn risk prediction
   */
  @Post('predict/batch')
  @HttpCode(HttpStatus.OK)
  @UsePipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: false,
      transform: true,
    }),
  )
  async predictBatch(@Body() dto: BatchPredictDto): Promise<BatchPredictionResponse> {
    return this.churnService.predictBatch(dto);
  }

  /**
   * GET /api/churn/history
   * Retrieve churn prediction history
   */
  @Get('history')
  @HttpCode(HttpStatus.OK)
  async getHistory(
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ): Promise<ChurnHistoryItem[]> {
    const parsedLimit = limit ? Math.min(parseInt(limit, 10), 100) : 50;
    const parsedOffset = offset ? Math.max(parseInt(offset, 10), 0) : 0;
    return this.churnService.getHistory(parsedLimit, parsedOffset);
  }
}
