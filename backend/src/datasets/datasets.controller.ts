import {
  Controller,
  Get,
  Post,
  Param,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { DatasetsService } from './datasets.service';
import {
  DatasetMetadataDto,
  UploadDatasetResponseDto,
} from './dto/dataset-response.dto';
import { BatchPredictionResponse } from '../ml-client/ml-client.service';

@Controller('datasets')
export class DatasetsController {
  constructor(private readonly datasetsService: DatasetsService) {}

  /**
   * Retrieves all registered datasets.
   */
  @Get()
  async getDatasets(): Promise<DatasetMetadataDto[]> {
    return this.datasetsService.findAll();
  }

  /**
   * Uploads and profiles a real CSV dataset, computing Data Quality Report and preview.
   */
  @Post('upload')
  @UseInterceptors(FileInterceptor('file'))
  async uploadCsv(
    @UploadedFile() file: any,
  ): Promise<UploadDatasetResponseDto> {
    if (!file) {
      throw new BadRequestException('No file provided in form-data field "file".');
    }
    return this.datasetsService.uploadAndProfileCsv(file);
  }

  /**
   * Retrieves metadata for a specific dataset by key or ID.
   */
  @Get(':keyOrId')
  async getDataset(@Param('keyOrId') keyOrId: string): Promise<DatasetMetadataDto> {
    return this.datasetsService.findByKeyOrId(keyOrId);
  }

  /**
   * Runs batch churn prediction against an uploaded, schema-compatible CSV dataset.
   */
  @Post(':keyOrId/churn/predict')
  async predictDatasetChurn(
    @Param('keyOrId') keyOrId: string,
  ): Promise<BatchPredictionResponse> {
    return this.datasetsService.predictDatasetChurn(keyOrId);
  }
}
