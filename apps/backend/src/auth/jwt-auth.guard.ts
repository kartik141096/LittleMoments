import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, IS_PUBLIC_KEY } from '../common/decorators';
import { Errors } from '../common/api-error';
import { AccessTokenPayload } from './sessions.service';
import { sessionAllowsAccess } from './refresh-policy';

/**
 * Global guard: verifies the access JWT (signature, expiry, iss, aud) and checks on every request
 * that its session is still live, so logout / revocation / account deletion take effect immediately.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [ctx.getHandler(), ctx.getClass()]);
    if (isPublic) return true;

    const req = ctx.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    const header = req.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : undefined;
    if (!token) throw Errors.unauthenticated();

    let payload: AccessTokenPayload;
    try {
      payload = await this.jwt.verifyAsync<AccessTokenPayload>(token);
    } catch {
      throw Errors.unauthenticated('Your session has expired. Please sign in again.');
    }
    if (typeof payload.sub !== 'string' || typeof payload.sid !== 'string') throw Errors.unauthenticated();

    const session = await this.prisma.session.findUnique({
      where: { id: payload.sid },
      select: {
        id: true,
        userId: true,
        familyId: true,
        revokedAt: true,
        expiresAt: true,
        user: { select: { status: true } },
      },
    });
    if (!session || !sessionAllowsAccess(session, payload.sub, session.user.status === 'ACTIVE', new Date())) {
      throw Errors.unauthenticated('Your session has ended. Please sign in again.');
    }
    req.user = {
      userId: session.userId,
      sessionId: session.id,
      familyId: session.familyId,
    };
    return true;
  }
}
