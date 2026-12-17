import {
  IsDateString,
  IsArray,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { PayoutCurrency, UserRole } from '../generated/prisma/enums.js';

export class CreateScriptDto {
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  title!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(10_000)
  text!: string;

  @IsOptional()
  @IsEnum(['GLOBAL', 'PERSONAL'])
  scope?: 'GLOBAL' | 'PERSONAL';
}

export class CreateShiftDto {
  @IsString()
  userId!: string;

  @IsDateString()
  date!: string;

  @IsEnum(UserRole)
  position!: UserRole;

  @IsString()
  @MaxLength(5)
  start!: string;

  @IsString()
  @MaxLength(5)
  end!: string;
}

export class CreateSaleDto {
  @IsOptional()
  @IsDateString()
  at?: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(1_000_000)
  amount!: number;

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  label!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(160)
  fan!: string;

  @IsOptional()
  @IsString()
  fanProfileUrl?: string;

  @IsOptional()
  @IsString()
  modelId?: string;

  @IsOptional()
  @IsString()
  mediaId?: string;

  @IsOptional()
  @IsString()
  userId?: string;
}

export class UpdateWalletDto {
  @IsString()
  @MinLength(32)
  @MaxLength(44)
  address!: string;

  @IsEnum(PayoutCurrency)
  currency!: PayoutCurrency;

  @IsOptional()
  autoWithdraw?: boolean;
}

export class CreatePayoutDto {
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(20)
  @Max(1_000_000)
  amountUsd!: number;

  @IsEnum(PayoutCurrency)
  currency!: PayoutCurrency;
}

export class CreateInvoiceDto {
  @IsString()
  memberId!: string;

  @Type(() => Number)
  @IsInt()
  periodStart!: number;
}

export class CreateMediaDto {
  @IsString()
  modelId!: string;
}
