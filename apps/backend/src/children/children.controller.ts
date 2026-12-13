import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import type { ChildDto, HomeSummaryDto } from '@little-moments/shared';
import { AuthUser, CurrentUser } from '../common/decorators';
import { ChildrenService } from './children.service';
import { ChildIdOnlyParam, CreateChildDto, UpdateChildDto } from './dto/child.dto';

@Controller('children')
export class ChildrenController {
  constructor(private readonly children: ChildrenService) {}

  @Get()
  list(@CurrentUser() u: AuthUser): Promise<ChildDto[]> {
    return this.children.list(u.userId);
  }

  @Post()
  create(@CurrentUser() u: AuthUser, @Body() dto: CreateChildDto): Promise<ChildDto> {
    return this.children.create(u.userId, dto);
  }

  @Get(':id')
  get(@CurrentUser() u: AuthUser, @Param() p: ChildIdOnlyParam): Promise<ChildDto> {
    return this.children.get(u.userId, p.id);
  }

  @Patch(':id')
  update(@CurrentUser() u: AuthUser, @Param() p: ChildIdOnlyParam, @Body() dto: UpdateChildDto): Promise<ChildDto> {
    return this.children.update(u.userId, p.id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@CurrentUser() u: AuthUser, @Param() p: ChildIdOnlyParam): Promise<void> {
    await this.children.remove(u.userId, p.id);
  }

  @Get(':id/home')
  home(@CurrentUser() u: AuthUser, @Param() p: ChildIdOnlyParam): Promise<HomeSummaryDto> {
    return this.children.home(u.userId, p.id);
  }
}
