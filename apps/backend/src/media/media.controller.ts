import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import type { GalleryItemDto, MediaAssetDto, Paginated, RequestUploadResponse, SignedUrlResponse } from '@little-moments/shared';
import { AuthUser, CurrentUser } from '../common/decorators';
import { MediaService } from './media.service';
import { AssetIdParam, ChildIdParam, GalleryQueryDto, RequestUploadDto } from './dto/media.dto';

@Controller()
export class MediaController {
  constructor(private readonly media: MediaService) {}

  @Post('media/uploads')
  requestUpload(@CurrentUser() user: AuthUser, @Body() dto: RequestUploadDto): Promise<RequestUploadResponse> {
    return this.media.requestUpload(user.userId, dto);
  }

  @Post('media/uploads/:assetId/complete')
  @HttpCode(200)
  complete(@CurrentUser() user: AuthUser, @Param() p: AssetIdParam): Promise<MediaAssetDto> {
    return this.media.completeUpload(user.userId, p.assetId);
  }

  @Get('media/:assetId')
  get(@CurrentUser() user: AuthUser, @Param() p: AssetIdParam): Promise<MediaAssetDto> {
    return this.media.get(user.userId, p.assetId);
  }

  @Get('media/:assetId/download')
  download(@CurrentUser() user: AuthUser, @Param() p: AssetIdParam): Promise<SignedUrlResponse> {
    return this.media.download(user.userId, p.assetId);
  }

  @Delete('media/:assetId')
  @HttpCode(204)
  async remove(@CurrentUser() user: AuthUser, @Param() p: AssetIdParam): Promise<void> {
    await this.media.remove(user.userId, p.assetId);
  }

  @Get('children/:childId/media')
  gallery(@CurrentUser() user: AuthUser, @Param() p: ChildIdParam, @Query() q: GalleryQueryDto): Promise<Paginated<GalleryItemDto>> {
    return this.media.gallery(user.userId, p.childId, q);
  }
}
