import { Type } from 'class-transformer';
import { IsDateString, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';

export class CreatePpvOrderDto {
  @IsUUID() socialMediaId!: string;
  @IsUUID() conversationId!: string;
  @IsUUID() mediaId!: string;
}

export class SetPpvPriceDto {
  @IsUUID() chatterId!: string;
  @IsUUID() mediaId!: string;
  @IsString() priceUsd!: string;
}

export class PaymentQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit = 50;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) page = 0;
  @IsOptional() @IsString() status?: string;
  @IsOptional() @IsUUID() chatterId?: string;
  @IsOptional() @IsUUID() customerId?: string;
  @IsOptional() @IsDateString() from?: string;
  @IsOptional() @IsDateString() to?: string;
  @IsOptional() @IsIn(['createdAt', 'providerCreatedAt', 'amountUsd', 'status']) sortBy: 'createdAt' | 'providerCreatedAt' | 'amountUsd' | 'status' = 'createdAt';
  @IsOptional() @IsIn(['asc', 'desc']) order: 'asc' | 'desc' = 'desc';
}

export class SalesQueryDto extends PaymentQueryDto {}
