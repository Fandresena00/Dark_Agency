import {
  IsArray,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { UserRole } from '../../generated/prisma/enums.js';

export class CreateRoleDto {
  @IsEnum(UserRole)
  name!: UserRole;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  description?: string;
}

export class UpdateRoleDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  description?: string;

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  permissionIds?: string[];
}
