import { Module } from '@nestjs/common';
import { ChurnController } from './churn.controller';
import { ChurnService } from './churn.service';
import { MlClientModule } from '../ml-client/ml-client.module';

@Module({
  imports: [MlClientModule],
  controllers: [ChurnController],
  providers: [ChurnService],
  exports: [ChurnService],
})
export class ChurnModule {}
