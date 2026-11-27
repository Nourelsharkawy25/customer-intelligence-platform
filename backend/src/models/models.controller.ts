import { Controller, Get, Param } from '@nestjs/common';
import { ModelsService, ModelSummaryDto, ModelEvaluationDto } from './models.service';

@Controller('models')
export class ModelsController {
  constructor(private readonly modelsService: ModelsService) {}

  /**
   * GET /api/models
   * Returns metadata for all deployed models
   */
  @Get()
  async getModels(): Promise<ModelSummaryDto[]> {
    return this.modelsService.getModels();
  }

  /**
   * GET /api/models/evaluation
   * Returns evaluation metrics for the default active model
   */
  @Get('evaluation')
  async getDefaultEvaluation(): Promise<ModelEvaluationDto> {
    return this.modelsService.getEvaluation();
  }

  /**
   * GET /api/models/:id/evaluation
   * Returns evaluation metrics for a specific model ID
   */
  @Get(':id/evaluation')
  async getModelEvaluation(@Param('id') id: string): Promise<ModelEvaluationDto> {
    return this.modelsService.getEvaluation(id);
  }
}
