import {
  IsNumber,
  IsString,
  IsNotEmpty,
  IsIn,
  IsOptional,
  IsArray,
  ValidateNested,
  ArrayMinSize,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CustomerRecordDto {
  @Type(() => Number)
  @IsNumber({}, { message: 'Age must be a number' })
  @IsNotEmpty({ message: 'Age is required' })
  Age: number;

  @IsString({ message: 'Gender must be a string' })
  @IsNotEmpty({ message: 'Gender is required' })
  @IsIn(['Female', 'Male'], { message: "Gender must be either 'Female' or 'Male'" })
  Gender: string;

  @Type(() => Number)
  @IsNumber({}, { message: 'Tenure must be a number' })
  @IsNotEmpty({ message: 'Tenure is required' })
  Tenure: number;

  @Type(() => Number)
  @IsNumber({}, { message: 'Usage Frequency must be a number' })
  @IsNotEmpty({ message: 'Usage Frequency is required' })
  'Usage Frequency': number;

  @Type(() => Number)
  @IsNumber({}, { message: 'Support Calls must be a number' })
  @IsNotEmpty({ message: 'Support Calls is required' })
  'Support Calls': number;

  @Type(() => Number)
  @IsNumber({}, { message: 'Payment Delay must be a number' })
  @IsNotEmpty({ message: 'Payment Delay is required' })
  'Payment Delay': number;

  @IsString({ message: 'Subscription Type must be a string' })
  @IsNotEmpty({ message: 'Subscription Type is required' })
  @IsIn(['Standard', 'Basic', 'Premium'], {
    message: "Subscription Type must be one of: 'Standard', 'Basic', 'Premium'",
  })
  'Subscription Type': string;

  @IsString({ message: 'Contract Length must be a string' })
  @IsNotEmpty({ message: 'Contract Length is required' })
  @IsIn(['Annual', 'Monthly', 'Quarterly'], {
    message: "Contract Length must be one of: 'Annual', 'Monthly', 'Quarterly'",
  })
  'Contract Length': string;

  @Type(() => Number)
  @IsNumber({}, { message: 'Total Spend must be a number' })
  @IsNotEmpty({ message: 'Total Spend is required' })
  'Total Spend': number;

  @Type(() => Number)
  @IsNumber({}, { message: 'Last Interaction must be a number' })
  @IsNotEmpty({ message: 'Last Interaction is required' })
  'Last Interaction': number;

  @Type(() => Number)
  @IsNumber({}, { message: 'Spend_Per_Tenure must be a number' })
  @IsOptional()
  Spend_Per_Tenure?: number;

  @Type(() => Number)
  @IsNumber({}, { message: 'Support_Calls_Per_Usage must be a number' })
  @IsOptional()
  Support_Calls_Per_Usage?: number;
}

export class BatchPredictDto {
  @IsArray({ message: 'records must be an array' })
  @ArrayMinSize(1, { message: 'Batch request must contain at least one customer record' })
  @ValidateNested({ each: true })
  @Type(() => CustomerRecordDto)
  records: CustomerRecordDto[];
}
