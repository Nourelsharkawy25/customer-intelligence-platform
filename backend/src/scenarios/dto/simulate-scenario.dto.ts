import {
  IsNumber,
  IsNotEmpty,
  Min,
  Max,
  IsOptional,
  IsArray,
} from 'class-validator';

export class SimulateScenarioDto {
  @IsNumber({}, { message: 'budget must be a number' })
  @IsNotEmpty({ message: 'budget is required' })
  @Min(0, { message: 'budget cannot be negative' })
  budget: number;

  @IsNumber({}, { message: 'costPerContact must be a number' })
  @IsNotEmpty({ message: 'costPerContact is required' })
  @Min(0.01, { message: 'costPerContact must be greater than 0' })
  costPerContact: number;

  @IsNumber({}, { message: 'minRiskThreshold must be a number between 0 and 1' })
  @IsNotEmpty({ message: 'minRiskThreshold is required' })
  @Min(0, { message: 'minRiskThreshold must be between 0 and 1' })
  @Max(1, { message: 'minRiskThreshold must be between 0 and 1' })
  minRiskThreshold: number;

  @IsNumber({}, { message: 'assumedResponseRate must be a number between 0 and 1' })
  @IsNotEmpty({ message: 'assumedResponseRate is required' })
  @Min(0, { message: 'assumedResponseRate must be between 0 and 1' })
  @Max(1, { message: 'assumedResponseRate must be between 0 and 1' })
  assumedResponseRate: number;

  @IsNumber({}, { message: 'assumedCustomerValue must be a number' })
  @IsOptional()
  @Min(0, { message: 'assumedCustomerValue cannot be negative' })
  assumedCustomerValue?: number;

  @IsArray({ message: 'customerProbabilities must be an array of numbers' })
  @IsOptional()
  customerProbabilities?: number[];

  @IsNumber({}, { message: 'totalAtRiskPool must be a number' })
  @IsOptional()
  @Min(1, { message: 'totalAtRiskPool must be at least 1' })
  totalAtRiskPool?: number;
}
