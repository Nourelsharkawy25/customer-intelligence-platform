import {
  IsOptional,
  IsNumber,
  Min,
  Max,
  IsInt,
  IsBoolean,
  IsIn,
} from 'class-validator';

export class UpdateSettingsDto {
  @IsOptional()
  @IsNumber({}, { message: 'minRocAucThreshold must be a valid number' })
  @Min(0.8, { message: 'minRocAucThreshold cannot be lower than 0.80' })
  @Max(0.96, { message: 'minRocAucThreshold cannot exceed 0.96' })
  minRocAucThreshold?: number;

  @IsOptional()
  @IsInt({ message: 'trainSplit must be an integer' })
  @IsIn([70, 75, 80], {
    message: 'trainSplit must be one of the supported values: 70, 75, 80',
  })
  trainSplit?: number;

  @IsOptional()
  @IsInt({ message: 'randomSeed must be an integer' })
  @Min(0, { message: 'randomSeed must be non-negative' })
  randomSeed?: number;

  @IsOptional()
  @IsBoolean({ message: 'autoCanaryRamp must be a boolean' })
  autoCanaryRamp?: boolean;

  @IsOptional()
  @IsBoolean({ message: 'treeShapFastPath must be a boolean' })
  treeShapFastPath?: boolean;

  @IsOptional()
  @IsBoolean({ message: 'driftAlerts must be a boolean' })
  driftAlerts?: boolean;

  @IsOptional()
  @IsIn(['median', 'mean', 'knn', 'drop'], {
    message: 'imputationPolicy must be one of: median, mean, knn, drop',
  })
  imputationPolicy?: 'median' | 'mean' | 'knn' | 'drop';

  @IsOptional()
  @IsInt({ message: 'maxBatchUploadMB must be an integer' })
  @Min(50, { message: 'maxBatchUploadMB must be at least 50 MB' })
  @Max(1000, { message: 'maxBatchUploadMB cannot exceed 1000 MB' })
  maxBatchUploadMB?: number;

  @IsOptional()
  @IsBoolean({ message: 'autoCastNumerics must be a boolean' })
  autoCastNumerics?: boolean;
}
