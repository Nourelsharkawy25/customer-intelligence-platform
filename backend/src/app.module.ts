import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma/prisma.module';
import { HealthModule } from './health/health.module';
import { SettingsModule } from './settings/settings.module';
import { DatasetsModule } from './datasets/datasets.module';
import { MlClientModule } from './ml-client/ml-client.module';
import { ChurnModule } from './churn/churn.module';
import { ModelsModule } from './models/models.module';
import { ScenariosModule } from './scenarios/scenarios.module';
import { SegmentationModule } from './segmentation/segmentation.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '.env.local'],
    }),
    PrismaModule,
    HealthModule,
    SettingsModule,
    DatasetsModule,
    MlClientModule,
    ChurnModule,
    ModelsModule,
    ScenariosModule,
    SegmentationModule,
  ],
})
export class AppModule {}
