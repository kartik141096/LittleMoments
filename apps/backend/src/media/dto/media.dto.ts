import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, IsUUID, MaxLength, Min, Max } from 'class-validator';
import { MAX_PAGE_SIZE, MEDIA_KINDS, type MediaKind } from '@little-moments/shared';

export class RequestUploadDto {
  @IsUUID('all', { message: "We couldn't find that child profile." })
  childId!: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.toUpperCase() : value))
  @IsIn(MEDIA_KINDS, { message: 'Please choose a photo, video or audio recording.' })
  kind!: MediaKind;

  // Parameters are dropped: browsers report e.g. `audio/webm;codecs=opus` for MediaRecorder output.
  @Transform(({ value }) => (typeof value === 'string' ? value.split(';')[0].trim().toLowerCase() : value))
  @IsString()
  @MaxLength(100)
  mimeType!: string;

  @IsInt({ message: 'The file size is missing.' })
  @Min(1, { message: 'That file appears to be empty.' })
  sizeBytes!: number;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  fileName?: string;

  /** `avatar` (docs/API.md) restricts the upload to photos; otherwise the flow is identical. */
  @IsOptional()
  @IsIn(['memory', 'avatar'])
  purpose?: 'memory' | 'avatar';
}

export class GalleryQueryDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.toUpperCase() : value))
  @IsIn(MEDIA_KINDS, { message: 'Please filter by photo, video or audio.' })
  kind?: MediaKind;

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
}

export class AssetIdParam {
  @IsUUID('all', { message: "We couldn't find that photo, video or recording." })
  assetId!: string;
}

export class ChildIdParam {
  @IsUUID('all', { message: "We couldn't find that child profile." })
  childId!: string;
}
