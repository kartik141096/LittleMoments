import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Inject, Param, Post, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { ErrorCodes, type AuthResponse, type AuthTokens, type SessionInfo } from '@little-moments/shared';
import { AuthUser, CurrentUser, Public } from '../common/decorators';
import { APP_CONFIG, AppConfig, loadConfig } from '../config/env';
import { ApiError } from '../common/api-error';
import { AuthService } from './auth.service';
import { SessionMeta, SessionsService } from './sessions.service';
import {
  LoginDto,
  OptionalRefreshDto,
  RefreshDto,
  RegisterDto,
  SessionIdParam,
} from './dto/auth.dto';
import { clearRefreshCookie, isWebClient, refreshTokenFromCookie, setRefreshCookie } from './web-session';

// Stricter per-IP limit for credential endpoints (docs/API.md: 10 req/min).
const AuthThrottle = () => Throttle({ default: { limit: loadConfig().RATE_LIMIT_AUTH_PER_MIN, ttl: 60_000 } });

function metaOf(req: Request): SessionMeta {
  return { userAgent: req.headers['user-agent'] ?? null, ipAddress: req.ip ?? null };
}

const SESSION_ENDED = 'Your session has ended. Please sign in again.';
const invalidRefresh = () => new ApiError(HttpStatus.UNAUTHORIZED, ErrorCodes.INVALID_REFRESH_TOKEN, SESSION_ENDED);
// Same shape the validation pipe produced when `refreshToken` was a required body field.
const missingRefreshToken = () =>
  new ApiError(HttpStatus.BAD_REQUEST, ErrorCodes.VALIDATION_FAILED, 'Some details need another look.', [
    { field: 'refreshToken', message: SESSION_ENDED },
  ]);

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly sessions: SessionsService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /** Web clients get the refresh token as an HttpOnly cookie and `refreshToken: null` in the body. */
  private deliver(req: Request, res: Response, tokens: AuthTokens): AuthTokens {
    if (!isWebClient(req) || !tokens.refreshToken) return tokens;
    setRefreshCookie(res, tokens.refreshToken, this.config);
    return { ...tokens, refreshToken: null };
  }

  /** Body token first; the `lm_rt` cookie is only considered for `X-Client: web` requests. */
  private refreshTokenOf(req: Request, bodyToken: string | undefined): string | undefined {
    return bodyToken ?? refreshTokenFromCookie(req);
  }

  @Public()
  @AuthThrottle()
  @Post('register')
  async register(
    @Body() dto: RegisterDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponse> {
    const result = await this.auth.register(dto, metaOf(req));
    return { ...result, tokens: this.deliver(req, res, result.tokens) };
  }

  @Public()
  @AuthThrottle()
  @Post('login')
  @HttpCode(200)
  async login(@Body() dto: LoginDto, @Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<AuthResponse> {
    const result = await this.auth.login(dto, metaOf(req));
    return { ...result, tokens: this.deliver(req, res, result.tokens) };
  }

  @Public()
  @AuthThrottle()
  @Post('refresh')
  @HttpCode(200)
  async refresh(@Body() dto: RefreshDto, @Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<AuthTokens> {
    const web = isWebClient(req);
    const token = this.refreshTokenOf(req, dto.refreshToken);
    if (!token) {
      if (!web) throw missingRefreshToken();
      clearRefreshCookie(res, this.config);
      throw invalidRefresh();
    }
    try {
      return this.deliver(req, res, await this.sessions.refresh(token, metaOf(req)));
    } catch (err) {
      // Only a rejected token clears the cookie; a transient failure (e.g. database down) must not sign the user out.
      if (web && err instanceof ApiError && err.code === ErrorCodes.INVALID_REFRESH_TOKEN) clearRefreshCookie(res, this.config);
      throw err;
    }
  }

  @Post('logout')
  @HttpCode(204)
  async logout(
    @CurrentUser() user: AuthUser,
    @Body() dto: OptionalRefreshDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    if (isWebClient(req)) clearRefreshCookie(res, this.config);
    await this.sessions.logout(user.userId, user.familyId, this.refreshTokenOf(req, dto.refreshToken));
  }

  @Get('sessions')
  listSessions(@CurrentUser() user: AuthUser): Promise<SessionInfo[]> {
    return this.sessions.list(user.userId, user.familyId);
  }

  @Delete('sessions/:id')
  @HttpCode(204)
  async revokeSession(@CurrentUser() user: AuthUser, @Param() params: SessionIdParam): Promise<void> {
    await this.sessions.revokeById(user.userId, params.id);
  }

  @Post('sessions/revoke-others')
  @HttpCode(204)
  async revokeOthers(@CurrentUser() user: AuthUser, @Body() dto: RefreshDto, @Req() req: Request): Promise<void> {
    const token = this.refreshTokenOf(req, dto.refreshToken);
    if (!token) {
      if (!isWebClient(req)) throw missingRefreshToken();
      throw invalidRefresh();
    }
    await this.auth.revokeOthers(user.userId, token);
  }
}
