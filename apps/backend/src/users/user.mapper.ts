import { User } from '@prisma/client';
import type { UserDto } from '@little-moments/shared';
import { MediaUrlService } from '../storage/media-url.service';

export async function toUserDto(user: User, urls: MediaUrlService): Promise<UserDto> {
  return {
    id: user.id,
    name: user.name,
    avatarUrl: (await urls.avatarUrls(user.avatarKey)).avatarUrl,
    createdAt: user.createdAt.toISOString(),
  };
}
