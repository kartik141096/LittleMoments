import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Session } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { ErrorCodes, type AuthTokens, type SessionInfo } from '@little-moments/shared';
import { PrismaService } from '../prisma/prisma.service';
import { APP_CONFIG, AppConfig } from '../config/env';
import { ApiError, Errors } from '../common/api-error';
import { randomToken, sha256Hex } from '../common/crypto';
import { decideRefresh } from './refresh-policy';

export interface SessionMeta {
  deviceName?: string | null;
  userAgent?: string | null;
  ipAddress?: string | null;
}

export interface AccessTokenPayload {
  sub: string;
  sid: string;
}

const invalidRefresh = () =>
  new ApiError(HttpStatus.UNAUTHORIZED, ErrorCodes.INVALID_REFRESH_TOKEN, 'Your session has ended. Please sign in again.');

/**
 * Sessions & tokens. Each login starts a session *family*; every refresh creates a new row in the
 * family and marks the previous one `rotatedAt`. Presenting a rotated token again revokes the family.
 */
@Injectable()
export class SessionsService {
  private readonly logger = new Logger(SessionsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  private refreshExpiry(now = new Date()): Date {
    return new Date(now.getTime() + this.config.REFRESH_TOKEN_TTL_DAYS * 86_400_000);
  }

  async start(userId: string, meta: SessionMeta): Promise<AuthTokens> {
    const refreshToken = randomToken(32);
    const session = await this.prisma.session.create({
      data: {
        userId,
        familyId: randomUUID(),
        refreshTokenHash: sha256Hex(refreshToken),
        deviceName: meta.deviceName?.slice(0, 100) ?? null,
        userAgent: meta.userAgent?.slice(0, 300) ?? null,
        ipAddress: meta.ipAddress ?? null,
        expiresAt: this.refreshExpiry(),
      },
    });
    return this.tokensFor(session, refreshToken);
  }

  private async tokensFor(session: Session, refreshToken: string): Promise<AuthTokens> {
    const payload: AccessTokenPayload = { sub: session.userId, sid: session.id };
    const accessToken = await this.jwt.signAsync(payload);
    return {
      accessToken,
      refreshToken,
      accessTokenExpiresAt: new Date(Date.now() + this.config.JWT_ACCESS_TTL_SECONDS * 1000).toISOString(),
    };
  }

  async refresh(refreshToken: string, meta: SessionMeta): Promise<AuthTokens> {
    const now = new Date();
    const session = await this.prisma.session.findUnique({
      where: { refreshTokenHash: sha256Hex(refreshToken) },
      include: { user: { select: { status: true } } },
    });
    const decision = decideRefresh(
      session && { ...session, userActive: session.user.status === 'ACTIVE' },
      now,
    );
    if (decision.action === 'revoke-family') {
      await this.revokeFamily(session!.familyId);
      this.logger.warn({ sessionFamily: session!.familyId }, 'Refresh token reuse detected; session family revoked');
      throw invalidRefresh();
    }
    if (decision.action === 'reject') throw invalidRefresh();

    const next = randomToken(32);
    const created = await this.prisma.$transaction(async (tx) => {
      // Conditional update: if two requests race with the same token only one wins;
      // the loser is treated as reuse.
      const { count } = await tx.session.updateMany({
        where: { id: session!.id, rotatedAt: null, revokedAt: null },
        data: { rotatedAt: now, lastUsedAt: now },
      });
      if (count !== 1) return null;
      return tx.session.create({
        data: {
          userId: session!.userId,
          familyId: session!.familyId,
          refreshTokenHash: sha256Hex(next),
          deviceName: session!.deviceName,
          userAgent: meta.userAgent?.slice(0, 300) ?? session!.userAgent,
          ipAddress: meta.ipAddress ?? session!.ipAddress,
          expiresAt: this.refreshExpiry(now),
          lastUsedAt: now,
        },
      });
    });
    if (!created) {
      await this.revokeFamily(session!.familyId);
      throw invalidRefresh();
    }
    return this.tokensFor(created, next);
  }

  /** Finds the active (latest, un-rotated) session for a refresh token belonging to the user. */
  async findActiveByToken(userId: string, refreshToken: string): Promise<Session | null> {
    const s = await this.prisma.session.findUnique({ where: { refreshTokenHash: sha256Hex(refreshToken) } });
    if (!s || s.userId !== userId || s.revokedAt || s.rotatedAt || s.expiresAt <= new Date()) return null;
    return s;
  }

  async revokeFamily(familyId: string): Promise<number> {
    const { count } = await this.prisma.session.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return count;
  }

  async revokeAllForUser(userId: string, exceptFamilyId?: string): Promise<void> {
    await this.prisma.session.updateMany({
      where: { userId, revokedAt: null, ...(exceptFamilyId ? { familyId: { not: exceptFamilyId } } : {}) },
      data: { revokedAt: new Date() },
    });
  }

  async logout(userId: string, currentFamilyId: string, refreshToken?: string): Promise<void> {
    await this.revokeFamily(currentFamilyId);
    if (refreshToken) {
      const s = await this.prisma.session.findUnique({ where: { refreshTokenHash: sha256Hex(refreshToken) } });
      if (s && s.userId === userId && s.familyId !== currentFamilyId) await this.revokeFamily(s.familyId);
    }
  }

  /** One entry per signed-in device (session family). `id` is the family id, stable across refreshes. */
  async list(userId: string, currentFamilyId: string): Promise<SessionInfo[]> {
    const rows = await this.prisma.session.findMany({
      where: { userId, revokedAt: null },
      orderBy: { createdAt: 'asc' },
    });
    const now = new Date();
    const families = new Map<string, { first: Session; latest: Session }>();
    for (const r of rows) {
      const f = families.get(r.familyId);
      if (!f) families.set(r.familyId, { first: r, latest: r });
      else f.latest = r;
    }
    return [...families.entries()]
      .filter(([, f]) => !f.latest.rotatedAt && f.latest.expiresAt > now)
      .map(([familyId, f]) => ({
        id: familyId,
        deviceName: f.latest.deviceName,
        userAgent: f.latest.userAgent,
        createdAt: f.first.createdAt.toISOString(),
        lastUsedAt: f.latest.lastUsedAt.toISOString(),
        current: familyId === currentFamilyId,
      }))
      .sort((a, b) => Number(b.current) - Number(a.current) || b.lastUsedAt.localeCompare(a.lastUsedAt));
  }

  async revokeById(userId: string, familyId: string): Promise<void> {
    const { count } = await this.prisma.session.updateMany({
      where: { userId, familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (count === 0) throw Errors.notFound("We couldn't find that session.");
  }
}
