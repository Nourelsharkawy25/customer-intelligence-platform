import { Module } from '@nestjs/common';
import { SegmentationController } from './segmentation.controller';
import { SegmentationService } from './segmentation.service';
import { SegmentationMlClientService } from './segmentation-ml-client.service';

/**
 * Customer segmentation. Independent of the churn, datasets and models modules:
 * it has its own AI client and database tables. PrismaModule and ConfigModule are global.
 */
@Module({
  controllers: [SegmentationController],
  providers: [SegmentationService, SegmentationMlClientService],
})
export class SegmentationModule {}
