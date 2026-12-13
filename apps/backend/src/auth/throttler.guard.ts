import { ExecutionContext, Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { loadConfig } from '../config/env';

/** Rate-limits per signed-in user when known, otherwise per client IP. */
@Injectable()
export class AppThrottlerGuard extends ThrottlerGuard {
  protected override async getTracker(req: Record<string, any>): Promise<string> {
    const userId: string | undefined = req.user?.userId;
    return userId ? `user:${userId}` : `ip:${req.ip}`;
  }

  /** Namespaced so environments sharing one Redis (e.g. dev and tests) never share counters. */
  protected override generateKey(context: ExecutionContext, suffix: string, name: string): string {
    return `${loadConfig().REDIS_PREFIX}:${super.generateKey(context, suffix, name)}`;
  }
}
