import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import Redis from 'ioredis';
import { ErrorCodes, type AuthResponse } from '@little-moments/shared';
import { PrismaService } from '../prisma/prisma.service';
import { REDIS } from '../redis/redis.module';
import { APP_CONFIG, AppConfig } from '../config/env';
import { MediaUrlService } from '../storage/media-url.service';
import { ApiError, Errors } from '../common/api-error';
import { sha256Hex } from '../common/crypto';
import { toUserDto } from '../users/user.mapper';
import { getDummyHash, hashPassword, needsRehash, verifyPassword } from './password';
import { SessionMeta, SessionsService } from './sessions.service';
import { LoginDto, RegisterDto } from './dto/auth.dto';

const LOGIN_FAILURE_LIMIT = 10;
const LOGIN_FAILURE_WINDOW_SECONDS = 15 * 60;

const invalidCredentials = () =>
  new ApiError(HttpStatus.UNAUTHORIZED, ErrorCodes.INVALID_CREDENTIALS, "That sign-in address or password isn't quite right.");

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionsService,
    private readonly urls: MediaUrlService,
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async register(dto: RegisterDto, meta: SessionMeta): Promise<AuthResponse> {
    const existing = await this.prisma.user.findUnique({ where: { email: dto.email }, select: { id: true } });
    if (existing) {
      throw new ApiError(
        HttpStatus.CONFLICT,
        ErrorCodes.ACCOUNT_ALREADY_EXISTS,
        'An account with this sign-in address already exists. Try signing in instead.',
      );
    }
    const user = await this.prisma.user
      .create({ data: { email: dto.email, name: dto.name, passwordHash: await hashPassword(dto.password) } })
      .catch((err) => {
        if (err?.code === 'P2002') {
          throw new ApiError(HttpStatus.CONFLICT, ErrorCodes.ACCOUNT_ALREADY_EXISTS, 'An account with this sign-in address already exists. Try signing in instead.');
        }
        throw err;
      });
    const tokens = await this.sessions.start(user.id, meta);
    return { user: await toUserDto(user, this.urls), tokens };
  }

  async login(dto: LoginDto, meta: SessionMeta): Promise<AuthResponse> {
    const failKey = `${this.config.REDIS_PREFIX}:login-fail:${sha256Hex(dto.email)}`;
    const failures = Number(await this.redis.get(failKey)) || 0;
    if (failures >= LOGIN_FAILURE_LIMIT) {
      throw Errors.rateLimited('Too many sign-in attempts for this account. Please wait 15 minutes.');
    }

    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    // Always run a full scrypt verification so response time does not reveal whether the account exists.
    const ok = await verifyPassword(dto.password, user?.passwordHash ?? (await getDummyHash()));
    if (!user || !ok || user.status !== 'ACTIVE') {
      await this.redis.multi().incr(failKey).expire(failKey, LOGIN_FAILURE_WINDOW_SECONDS).exec();
      throw invalidCredentials();
    }
    await this.redis.del(failKey);
    if (needsRehash(user.passwordHash)) {
      await this.prisma.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(dto.password) } });
    }
    const tokens = await this.sessions.start(user.id, { ...meta, deviceName: dto.deviceName ?? null });
    return { user: await toUserDto(user, this.urls), tokens };
  }

  async revokeOthers(userId: string, refreshToken: string): Promise<void> {
    const session = await this.sessions.findActiveByToken(userId, refreshToken);
    if (!session) {
      throw new ApiError(HttpStatus.UNAUTHORIZED, ErrorCodes.INVALID_REFRESH_TOKEN, 'Your session has ended. Please sign in again.');
    }
    await this.sessions.revokeAllForUser(userId, session.familyId);
  }
}
