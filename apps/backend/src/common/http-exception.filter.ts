import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import { Prisma } from '@prisma/client';
import type { Response } from 'express';
import { ErrorCodes, type ApiErrorBody } from '@little-moments/shared';
import { ApiError } from './api-error';

const GENERIC: Record<number, { code: string; message: string }> = {
  400: { code: ErrorCodes.VALIDATION_FAILED, message: 'Please check the details and try again.' },
  401: { code: ErrorCodes.UNAUTHENTICATED, message: 'Please sign in to continue.' },
  403: { code: ErrorCodes.FORBIDDEN, message: "You don't have permission to do that." },
  404: { code: ErrorCodes.NOT_FOUND, message: "We couldn't find what you were looking for." },
  409: { code: ErrorCodes.CONFLICT, message: 'That clashes with something that already exists.' },
  413: { code: ErrorCodes.FILE_TOO_LARGE, message: "That's a little too large for us to accept." },
  429: { code: ErrorCodes.RATE_LIMITED, message: "That's a few too many tries. Please wait a moment and try again." },
};

const INTERNAL = {
  code: ErrorCodes.INTERNAL_ERROR,
  message: 'Something went wrong on our side. Please try again in a moment.',
};

/**
 * Turns every error into `{ error: { code, message, details? } }`.
 * Never exposes stack traces, Prisma messages or other internals.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exceptions');

  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    const { status, body } = this.toResponse(exception);
    if (res.headersSent) return;
    res.status(status).json(body);
  }

  toResponse(exception: unknown): { status: number; body: ApiErrorBody } {
    if (exception instanceof ApiError) {
      const r = exception.getResponse() as { code: string; message: string; details?: { field: string; message: string }[] };
      return { status: exception.getStatus(), body: { error: strip({ code: r.code, message: r.message, details: r.details }) } };
    }
    if (exception instanceof ThrottlerException) {
      return { status: 429, body: { error: GENERIC[429] } };
    }
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const generic = GENERIC[status] ?? (status >= 500 ? INTERNAL : { code: ErrorCodes.VALIDATION_FAILED, message: 'Please check the details and try again.' });
      if (status >= 500) this.logger.error({ err: describe(exception) }, 'Unhandled HTTP exception');
      return { status, body: { error: { ...generic } } };
    }
    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (exception.code === 'P2025') return { status: 404, body: { error: GENERIC[404] } };
      if (exception.code === 'P2002') return { status: 409, body: { error: GENERIC[409] } };
    }
    // Body-parser errors (malformed JSON, payload too large) are plain errors with a status.
    const maybeStatus = (exception as { status?: unknown })?.status;
    if (typeof maybeStatus === 'number' && maybeStatus >= 400 && maybeStatus < 500) {
      return { status: maybeStatus, body: { error: GENERIC[maybeStatus] ?? GENERIC[400] } };
    }
    this.logger.error({ err: describe(exception) }, 'Unhandled exception');
    return { status: HttpStatus.INTERNAL_SERVER_ERROR, body: { error: INTERNAL } };
  }
}

function strip<T extends { details?: unknown }>(o: T): T {
  if (o.details === undefined) delete o.details;
  return o;
}

/** Name + stack only: messages from drivers can contain query values. */
function describe(e: unknown): Record<string, unknown> {
  if (e instanceof Prisma.PrismaClientKnownRequestError) return { type: 'PrismaKnownError', code: e.code };
  // Prisma validation/runtime messages can echo query arguments (i.e. user content): name only.
  if (e instanceof Error && e.constructor.name.startsWith('Prisma')) return { type: e.constructor.name };
  if (e instanceof Error) return { type: e.name, stack: e.stack?.split('\n').slice(1, 7).join('\n') };
  return { type: typeof e };
}
