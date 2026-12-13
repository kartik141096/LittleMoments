import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsLatitude,
  IsLongitude,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  MAX_PAGE_SIZE,
  MEMORY_MAX_ATTACHMENTS,
  MEMORY_MAX_TAGS,
  MEMORY_STORY_MAX,
  MEMORY_TITLE_MAX,
  MEMORY_TYPE_FILTERS,
  MEMORY_VISIBILITIES,
  TAG_MAX_LENGTH,
  type MemoryTypeFilter,
  type MemoryVisibility,
} from '@little-moments/shared';
import { IsIsoDate, trimToNull } from '../../common/validators';

export class LocationDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(1, 120, { message: 'Please give the place a name (up to 120 characters).' })
  name!: string;

  @IsOptional()
  @IsLatitude({ message: 'That location looks incorrect.' })
  latitude?: number | null;

  @IsOptional()
  @IsLongitude({ message: 'That location looks incorrect.' })
  longitude?: number | null;
}

class MemoryFieldsDto {
  @IsOptional()
  @Transform(trimToNull)
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(MEMORY_TITLE_MAX, { message: `Titles can be up to ${MEMORY_TITLE_MAX} characters.` })
  title?: string | null;

  @IsOptional()
  @Transform(trimToNull)
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(MEMORY_STORY_MAX, { message: `Stories can be up to ${MEMORY_STORY_MAX} characters.` })
  story?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MEMORY_MAX_TAGS, { message: `You can add up to ${MEMORY_MAX_TAGS} tags.` })
  @IsString({ each: true })
  @MaxLength(TAG_MAX_LENGTH * 2, { each: true, message: `Tags can be up to ${TAG_MAX_LENGTH} characters.` })
  tags?: string[];

  @IsOptional()
  @IsIn(MEMORY_VISIBILITIES, { message: 'Please choose private or shared.' })
  visibility?: MemoryVisibility;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @ValidateNested()
  @Type(() => LocationDto)
  location?: LocationDto | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MEMORY_MAX_ATTACHMENTS, { message: `A memory can hold up to ${MEMORY_MAX_ATTACHMENTS} files.` })
  @ArrayUnique({ message: 'The same file was added twice.' })
  @IsUUID('all', { each: true, message: "We couldn't find one of the attached files." })
  attachmentIds?: string[];
}

export class CreateMemoryDto extends MemoryFieldsDto {
  @IsIsoDate()
  occurredAt!: string;
}

export class UpdateMemoryDto extends MemoryFieldsDto {
  @IsOptional()
  @IsIsoDate()
  occurredAt?: string;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUUID('all', { message: "We couldn't find that cover photo." })
  coverAssetId?: string | null;
}

export class AddAttachmentsDto {
  @IsArray()
  @ArrayMaxSize(MEMORY_MAX_ATTACHMENTS, { message: `A memory can hold up to ${MEMORY_MAX_ATTACHMENTS} files.` })
  @ArrayUnique({ message: 'The same file was added twice.' })
  @IsUUID('all', { each: true, message: "We couldn't find one of the attached files." })
  assetIds!: string[];
}

export class MemoryListQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(512)
  cursor?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE_SIZE)
  limit?: number;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.toLowerCase() : value))
  @IsIn(MEMORY_TYPE_FILTERS, { message: 'Please filter by photo, video, audio or text.' })
  type?: MemoryTypeFilter;

  @IsOptional()
  @IsString()
  @MaxLength(TAG_MAX_LENGTH * 2)
  tag?: string;

  @IsOptional()
  @IsIsoDate()
  from?: string;

  @IsOptional()
  @IsIsoDate()
  to?: string;
}

export class MemoryIdParam {
  @IsUUID('all', { message: "We couldn't find that memory." })
  id!: string;
}

export class MemoryAttachmentParam extends MemoryIdParam {
  @IsUUID('all', { message: "We couldn't find that photo, video or recording." })
  assetId!: string;
}
