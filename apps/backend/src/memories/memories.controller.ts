import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import type { MemoryDto, MemorySummaryDto, MonthCountDto, Paginated } from '@little-moments/shared';
import { AuthUser, CurrentUser } from '../common/decorators';
import { ChildIdParam } from '../media/dto/media.dto';
import { MemoriesService } from './memories.service';
import {
  AddAttachmentsDto,
  CreateMemoryDto,
  MemoryAttachmentParam,
  MemoryIdParam,
  MemoryListQueryDto,
  UpdateMemoryDto,
} from './dto/memory.dto';

@Controller()
export class MemoriesController {
  constructor(private readonly memories: MemoriesService) {}

  @Get('children/:childId/memories')
  list(@CurrentUser() u: AuthUser, @Param() p: ChildIdParam, @Query() q: MemoryListQueryDto): Promise<Paginated<MemorySummaryDto>> {
    return this.memories.list(u.userId, p.childId, q);
  }

  @Get('children/:childId/memories/months')
  months(@CurrentUser() u: AuthUser, @Param() p: ChildIdParam): Promise<MonthCountDto[]> {
    return this.memories.months(u.userId, p.childId);
  }

  @Post('children/:childId/memories')
  create(@CurrentUser() u: AuthUser, @Param() p: ChildIdParam, @Body() dto: CreateMemoryDto): Promise<MemoryDto> {
    return this.memories.create(u.userId, p.childId, dto);
  }

  @Get('memories/:id')
  get(@CurrentUser() u: AuthUser, @Param() p: MemoryIdParam): Promise<MemoryDto> {
    return this.memories.get(u.userId, p.id);
  }

  @Patch('memories/:id')
  update(@CurrentUser() u: AuthUser, @Param() p: MemoryIdParam, @Body() dto: UpdateMemoryDto): Promise<MemoryDto> {
    return this.memories.update(u.userId, p.id, dto);
  }

  @Delete('memories/:id')
  @HttpCode(204)
  async remove(@CurrentUser() u: AuthUser, @Param() p: MemoryIdParam): Promise<void> {
    await this.memories.remove(u.userId, p.id);
  }

  @Post('memories/:id/attachments')
  @HttpCode(200)
  addAttachments(@CurrentUser() u: AuthUser, @Param() p: MemoryIdParam, @Body() dto: AddAttachmentsDto): Promise<MemoryDto> {
    return this.memories.addAttachments(u.userId, p.id, dto);
  }

  @Delete('memories/:id/attachments/:assetId')
  removeAttachment(@CurrentUser() u: AuthUser, @Param() p: MemoryAttachmentParam): Promise<MemoryDto> {
    return this.memories.removeAttachment(u.userId, p.id, p.assetId);
  }
}
