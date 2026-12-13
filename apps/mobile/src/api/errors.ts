import { ErrorCodes, type ApiErrorBody } from '@little-moments/shared';

export const NETWORK_ERROR = 'NETWORK_ERROR';
export const UNKNOWN_ERROR = 'UNKNOWN_ERROR';

export interface FieldError {
  field: string;
  message: string;
}

/** Normalised error for every failed API call. `status` is 0 for network failures. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: FieldError[];

  constructor(status: number, code: string, message: string, details: FieldError[] = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }

  /** Message for a specific form field from a VALIDATION_FAILED response. */
  fieldMessage(field: string): string | undefined {
    return this.details.find((d) => d.field === field)?.message;
  }

  get isNetworkError(): boolean {
    return this.status === 0;
  }
}

export function isApiError(e: unknown): e is ApiError {
  return e instanceof ApiError;
}

const FALLBACK_MESSAGES: Record<number, string> = {
  400: 'Something in that request wasn’t quite right.',
  401: 'Please sign in again.',
  403: 'You don’t have permission to do that.',
  404: 'We couldn’t find what you were looking for.',
  409: 'That has changed since you last looked. Please try again.',
  413: 'That file is too large.',
  422: 'We couldn’t process that.',
  429: 'That’s a lot of requests in a short time. Please wait a moment and try again.',
};

const GENERIC_MESSAGE = 'Something went wrong on our side. Please try again in a moment.';

function isErrorBody(value: unknown): value is ApiErrorBody {
  if (!value || typeof value !== 'object') return false;
  const error = (value as { error?: unknown }).error;
  return !!error && typeof error === 'object' && typeof (error as { code?: unknown }).code === 'string';
}

/** Build an ApiError from an HTTP status and a parsed (possibly empty or non-standard) body. */
export function normaliseError(status: number, body: unknown): ApiError {
  if (isErrorBody(body)) {
    const { code, message, details } = body.error;
    const safeDetails = Array.isArray(details)
      ? details.filter((d): d is FieldError => !!d && typeof d.field === 'string' && typeof d.message === 'string')
      : [];
    return new ApiError(
      status,
      code,
      typeof message === 'string' && message.length > 0 ? message : FALLBACK_MESSAGES[status] ?? GENERIC_MESSAGE,
      safeDetails,
    );
  }
  if (status >= 500) return new ApiError(status, ErrorCodes.INTERNAL_ERROR, GENERIC_MESSAGE);
  if (status === 429) return new ApiError(status, ErrorCodes.RATE_LIMITED, FALLBACK_MESSAGES[429]);
  if (status === 401) return new ApiError(status, ErrorCodes.UNAUTHENTICATED, FALLBACK_MESSAGES[401]);
  return new ApiError(status, UNKNOWN_ERROR, FALLBACK_MESSAGES[status] ?? GENERIC_MESSAGE);
}

export function networkError(): ApiError {
  return new ApiError(
    0,
    NETWORK_ERROR,
    'We couldn’t reach Little Moments. Check your connection and try again.',
  );
}

/** A friendly message for any thrown value. */
export function errorMessage(e: unknown, fallback = GENERIC_MESSAGE): string {
  if (isApiError(e)) return e.message;
  return fallback;
}
