import { Controller, Get, Injectable, Param } from '@nestjs/common';
import { SUGGESTED_TAGS, tagSlug, type TagsResponse } from '@little-moments/shared';
import { AuthUser, CurrentUser } from '../common/decorators';
import { ChildIdParam } from '../media/dto/media.dto';
import { PrismaService } from '../prisma/prisma.service';
import { AccessService } from '../access/access.service';

@Injectable()
export class TagsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
  ) {}

  /** Suggested tags plus this child's own tags (only those on memories the caller can see). */
  async list(userId: string, childId: string): Promise<TagsResponse> {
    const access = await this.access.assertChild(userId, childId, 'child:view');
    const suggestedSlugs = new Set(SUGGESTED_TAGS.map((t) => tagSlug(t)));
    const tags = await this.prisma.tag.findMany({
      where: {
        childId,
        memories: { some: { memory: { deletedAt: null, ...this.access.memoryVisibilityWhere(userId, access) } } },
      },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, slug: true },
    });
    return { suggested: [...SUGGESTED_TAGS], custom: tags.filter((t) => !suggestedSlugs.has(t.slug)) };
  }
}

@Controller()
export class TagsController {
  constructor(private readonly tags: TagsService) {}

  @Get('children/:childId/tags')
  list(@CurrentUser() u: AuthUser, @Param() p: ChildIdParam): Promise<TagsResponse> {
    return this.tags.list(u.userId, p.childId);
  }
}
