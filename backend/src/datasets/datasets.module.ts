import { Module } from '@nestjs/common';
import { DatasetsController } from './datasets.controller';
import { DatasetsService } from './datasets.service';
import { PrismaModule } from '../prisma/prisma.module';
import { ChurnModule } from '../churn/churn.module';

@Module({
  imports: [PrismaModule, ChurnModule],
  controllers: [DatasetsController],
  providers: [DatasetsService],
  exports: [DatasetsService],
})
export class DatasetsModule {}
