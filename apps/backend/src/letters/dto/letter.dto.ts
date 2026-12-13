import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsNotEmptyObject,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  LETTER_CONTENT_MAX,
  LETTER_MAX_ATTACHMENTS,
  LETTER_TITLE_MAX,
  LETTER_UNLOCK_TYPES,
  type LetterUnlockType,
} from '@little-moments/shared';
import { IsIsoDate, trimToNull } from '../../common/validators';

export const LETTER_CATEGORY_MAX = 40;

const CONTENT_MESSAGE = `Please write a few words in your letter (up to ${LETTER_CONTENT_MAX.toLocaleString('en-GB')} characters).`;

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/**
 * `{ type: 'NONE' } | { type: 'DATE', date } | { type: 'AGE', age }`. Only the shape is checked
 * here; the meaning (future date, age not yet reached…) is checked by `resolveUnlock`, which
 * answers 422 INVALID_UNLOCK.
 */
export class LetterUnlockInputDto {
  @IsIn(LETTER_UNLOCK_TYPES, { message: 'Please choose when this letter should open.' })
  type!: LetterUnlockType;

  @IsOptional()
  date?: unknown;

  @IsOptional()
  age?: unknown;
}

class LetterFieldsDto {
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @Transform(trimToNull)
  @IsString()
  @MaxLength(LETTER_CATEGORY_MAX, { message: `Categories can be up to ${LETTER_CATEGORY_MAX} characters.` })
  category?: string | null;

  @IsOptional()
  @IsIsoDate()
  writtenAt?: string;

  @IsOptional()
  @IsObject({ message: 'Please choose when this letter should open.' })
  @IsNotEmptyObject({}, { message: 'Please choose when this letter should open.' })
  @ValidateNested()
  @Type(() => LetterUnlockInputDto)
  unlock?: LetterUnlockInputDto;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(LETTER_MAX_ATTACHMENTS, { message: `A letter can hold up to ${LETTER_MAX_ATTACHMENTS} files.` })
  @ArrayUnique({ message: 'The same file was added twice.' })
  @IsUUID('all', { each: true, message: "We couldn't find one of the attached files." })
  attachmentIds?: string[];
}

export class CreateLetterDto extends LetterFieldsDto {
  @Transform(trim)
  @IsString({ message: 'Please give your letter a title.' })
  @Length(1, LETTER_TITLE_MAX, { message: `Please give your letter a title (up to ${LETTER_TITLE_MAX} characters).` })
  title!: string;

  @Transform(trim)
  @IsString({ message: 'Please write a few words in your letter.' })
  @Length(1, LETTER_CONTENT_MAX, { message: CONTENT_MESSAGE })
  content!: string;
}

export class UpdateLetterDto extends LetterFieldsDto {
  @ValidateIf((_, v) => v !== undefined) // null is not a way to clear these
  @Transform(trim)
  @IsString({ message: 'Please give your letter a title.' })
  @Length(1, LETTER_TITLE_MAX, { message: `Please give your letter a title (up to ${LETTER_TITLE_MAX} characters).` })
  title?: string;

  @ValidateIf((_, v) => v !== undefined) // null is not a way to clear these
  @Transform(trim)
  @IsString({ message: 'Please write a few words in your letter.' })
  @Length(1, LETTER_CONTENT_MAX, { message: CONTENT_MESSAGE })
  content?: string;
}

export class LetterIdParam {
  @IsUUID('all', { message: "We couldn't find that letter." })
  id!: string;
}
