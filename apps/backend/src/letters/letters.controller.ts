import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import type { LetterDto, LetterSummaryDto } from '@little-moments/shared';
import { AuthUser, CurrentUser } from '../common/decorators';
import { ChildIdParam } from '../media/dto/media.dto';
import { LettersService } from './letters.service';
import { CreateLetterDto, LetterIdParam, UpdateLetterDto } from './dto/letter.dto';

@Controller()
export class LettersController {
  constructor(private readonly letters: LettersService) {}

  @Get('children/:childId/letters')
  list(@CurrentUser() u: AuthUser, @Param() p: ChildIdParam): Promise<LetterSummaryDto[]> {
    return this.letters.list(u.userId, p.childId);
  }

  @Post('children/:childId/letters')
  create(@CurrentUser() u: AuthUser, @Param() p: ChildIdParam, @Body() dto: CreateLetterDto): Promise<LetterDto> {
    return this.letters.create(u.userId, p.childId, dto);
  }

  @Get('letters/:id')
  get(@CurrentUser() u: AuthUser, @Param() p: LetterIdParam): Promise<LetterDto> {
    return this.letters.get(u.userId, p.id);
  }

  @Patch('letters/:id')
  update(@CurrentUser() u: AuthUser, @Param() p: LetterIdParam, @Body() dto: UpdateLetterDto): Promise<LetterDto> {
    return this.letters.update(u.userId, p.id, dto);
  }

  @Delete('letters/:id')
  @HttpCode(204)
  async remove(@CurrentUser() u: AuthUser, @Param() p: LetterIdParam): Promise<void> {
    await this.letters.remove(u.userId, p.id);
  }
}
