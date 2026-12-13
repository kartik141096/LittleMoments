import { Controller, Get, Inject, Res } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { Response } from 'express';
import Redis from 'ioredis';
import { Public } from '../common/decorators';
import { PrismaService } from '../prisma/prisma.service';
import { REDIS } from '../redis/redis.module';
import { STORAGE_PROVIDER, StorageProvider } from '../storage/storage.provider';

type Check = 'ok' | 'error';

async function withTimeout<T>(p: Promise<T>, ms = 3000): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([p, new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error('timeout')), ms)))]);
  } finally {
    clearTimeout(timer);
  }
}

@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
  ) {}

  @Public()
  @SkipThrottle()
  @Get()
  async check(@Res({ passthrough: true }) res: Response) {
    const run = async (fn: () => Promise<unknown>): Promise<Check> => {
      try {
        await withTimeout(fn());
        return 'ok';
      } catch {
        return 'error';
      }
    };
    const [database, redis, storage] = await Promise.all([
      run(() => this.prisma.$queryRaw`SELECT 1`),
      run(() => this.redis.ping()),
      run(() => this.storage.ping()),
    ]);
    const healthy = database === 'ok' && redis === 'ok' && storage === 'ok';
    res.status(healthy ? 200 : 503);
    return { status: healthy ? 'ok' : 'degraded', checks: { database, redis, storage } };
  }
}
