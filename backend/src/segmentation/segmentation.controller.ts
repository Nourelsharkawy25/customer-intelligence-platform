import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
  ValidationPipe,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { SegmentationService, UploadedCsvFile } from './segmentation.service';
import { ListCustomersQueryDto, ListRunsQueryDto, UploadSegmentationDto } from './dto/segmentation-query.dto';
import { SEGMENTATION_MAX_UPLOAD_BYTES } from './segmentation.constants';

const queryPipe = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: false, transform: true });

@Controller('segmentation')
export class SegmentationController {
  constructor(private readonly segmentationService: SegmentationService) {}

  /** GET /api/segmentation/model-info */
  @Get('model-info')
  getModelInfo() {
    return this.segmentationService.getModelInfo();
  }

  /** GET /api/segmentation/clusters */
  @Get('clusters')
  getClusters() {
    return this.segmentationService.getClusters();
  }

  /** GET /api/segmentation/runs?page=1&limit=20 */
  @Get('runs')
  listRuns(@Query(queryPipe) query: ListRunsQueryDto) {
    return this.segmentationService.listRuns(query);
  }

  /** GET /api/segmentation/runs/:id/summary */
  @Get('runs/:id/summary')
  getRunSummary(@Param('id') id: string) {
    return this.segmentationService.getRunSummary(id);
  }

  /** GET /api/segmentation/runs/:id/customers?page=1&limit=50&cluster=0&search=123 */
  @Get('runs/:id/customers')
  listCustomers(@Param('id') id: string, @Query(queryPipe) query: ListCustomersQueryDto) {
    return this.segmentationService.listCustomers(id, query);
  }

  /**
   * POST /api/segmentation/predict/upload (multipart/form-data)
   * Fields: `file` (CSV, max 100 MB) and optional `snapshot_date` (YYYY-MM-DD, transaction files only).
   */
  @Post('predict/upload')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: SEGMENTATION_MAX_UPLOAD_BYTES, files: 1 } }))
  uploadAndPredict(
    @UploadedFile() file: UploadedCsvFile,
    @Body(queryPipe) body: UploadSegmentationDto,
  ) {
    return this.segmentationService.predictFromUpload(file, body?.snapshot_date);
  }
}
