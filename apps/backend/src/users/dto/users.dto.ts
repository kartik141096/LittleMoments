import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsNotEmpty, IsOptional, IsString, IsUUID, Length, Matches, MaxLength, ValidateIf } from 'class-validator';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '@little-moments/shared';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const PASSWORD_MESSAGE = `Please use a password of ${PASSWORD_MIN_LENGTH} to ${PASSWORD_MAX_LENGTH} characters.`;
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

export class UpdateMeDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(1, 80, { message: 'Please enter your name (up to 80 characters).' })
  name?: string;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUUID('all', { message: "We couldn't find that photo." })
  avatarAssetId?: string | null;
}

export class ChangePasswordDto {
  @IsString()
  @IsNotEmpty({ message: 'Please enter your current password.' })
  @MaxLength(PASSWORD_MAX_LENGTH)
  currentPassword!: string;

  @IsString()
  @Length(PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH, { message: PASSWORD_MESSAGE })
  newPassword!: string;
}

export class DeleteAccountDto {
  @IsString()
  @IsNotEmpty({ message: 'Please enter your password to confirm.' })
  @MaxLength(PASSWORD_MAX_LENGTH)
  password!: string;
}

export class UpdatePreferencesDto {
  @IsOptional()
  @IsBoolean()
  pushEnabled?: boolean;

  @IsOptional()
  @IsIn(['off', 'weekly', 'monthly'], { message: 'Please choose off, weekly or monthly.' })
  reminderFrequency?: 'off' | 'weekly' | 'monthly';

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @Matches(HHMM, { message: 'Please use a time like 21:00.' })
  quietHoursStart?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @Matches(HHMM, { message: 'Please use a time like 08:00.' })
  quietHoursEnd?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  timezone?: string;

  @IsOptional()
  @IsBoolean()
  aiEnabled?: boolean;
}
