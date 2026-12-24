import {
  IsArray,
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class TelegramStartLoginDto {
  @IsString()
  @Matches(/^\+[1-9]\d{7,14}$/)
  phoneNumber!: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  displayName?: string;
}

export class TelegramVerifyLoginDto {
  @IsString()
  @MinLength(1)
  @MaxLength(32)
  code!: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(32)
  emailCode?: string;

  @IsString()
  @Matches(/^\+[1-9]\d{7,14}$/)
  phoneNumber!: string;
}

export class TelegramTwoFactorDto {
  @IsString()
  @MinLength(1)
  @MaxLength(256)
  password!: string;

  @IsString()
  @Matches(/^\+[1-9]\d{7,14}$/)
  phoneNumber!: string;
}

export class TelegramSendMessageDto {
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  peerId!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(4096)
  message!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  clientRequestId?: string;
}

export class AddTelegramQueueEntryDto {
  @IsUUID('4')
  socialMediaId!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  peerId!: string;
}

export class PinTelegramQueueEntryDto {
  @IsBoolean()
  isPinned!: boolean;
}

export class UpdateSocialMediaAccessDto {
  @IsBoolean()
  restrictedAccess!: boolean;

  @IsArray()
  @IsUUID('4', { each: true })
  userIds!: string[];
}

export class UpdateSocialMediaModelDto {
  @IsUUID('4')
  modelId!: string;
}
