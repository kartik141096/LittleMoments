import { Transform } from 'class-transformer';
import { IsOptional, IsString, IsUUID, Length, MaxLength, ValidateIf } from 'class-validator';
import { CHILD_DESCRIPTION_MAX, CHILD_NAME_MAX } from '@little-moments/shared';
import { IsIsoDate, trimToNull } from '../../common/validators';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateChildDto {
  @Transform(trim)
  @IsString()
  @Length(1, CHILD_NAME_MAX, { message: `Please enter a name (up to ${CHILD_NAME_MAX} characters).` })
  name!: string;

  @IsIsoDate({ message: 'Please choose a valid date of birth.' })
  dateOfBirth!: string;

  @IsOptional()
  @Transform(trimToNull)
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(CHILD_NAME_MAX, { message: `Nicknames can be up to ${CHILD_NAME_MAX} characters.` })
  nickname?: string | null;

  @IsOptional()
  @Transform(trimToNull)
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(CHILD_DESCRIPTION_MAX, { message: `The description can be up to ${CHILD_DESCRIPTION_MAX} characters.` })
  description?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUUID('all', { message: "We couldn't find that photo." })
  avatarAssetId?: string | null;
}

export class UpdateChildDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(1, CHILD_NAME_MAX, { message: `Please enter a name (up to ${CHILD_NAME_MAX} characters).` })
  name?: string;

  @IsOptional()
  @IsIsoDate({ message: 'Please choose a valid date of birth.' })
  dateOfBirth?: string;

  @IsOptional()
  @Transform(trimToNull)
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(CHILD_NAME_MAX, { message: `Nicknames can be up to ${CHILD_NAME_MAX} characters.` })
  nickname?: string | null;

  @IsOptional()
  @Transform(trimToNull)
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(CHILD_DESCRIPTION_MAX, { message: `The description can be up to ${CHILD_DESCRIPTION_MAX} characters.` })
  description?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUUID('all', { message: "We couldn't find that photo." })
  avatarAssetId?: string | null;
}

export class ChildIdOnlyParam {
  @IsUUID('all', { message: "We couldn't find that child profile." })
  id!: string;
}
