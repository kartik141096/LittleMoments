import { HttpException, HttpStatus } from '@nestjs/common';
import { ErrorCodes, type ErrorCode } from '@little-moments/shared';

export interface ErrorDetail {
  field: string;
  message: string;
}

/** An error that is safe to show to the user: stable code + warm, plain message. */
export class ApiError extends HttpException {
  constructor(
    status: HttpStatus,
    readonly code: ErrorCode,
    message: string,
    readonly details?: ErrorDetail[],
  ) {
    super({ code, message, details }, status);
  }
}

export const Errors = {
  childNotFound: () => new ApiError(HttpStatus.NOT_FOUND, ErrorCodes.CHILD_NOT_FOUND, "We couldn't find that child profile."),
  memoryNotFound: () => new ApiError(HttpStatus.NOT_FOUND, ErrorCodes.MEMORY_NOT_FOUND, "We couldn't find that memory."),
  letterNotFound: () => new ApiError(HttpStatus.NOT_FOUND, ErrorCodes.LETTER_NOT_FOUND, "We couldn't find that letter."),
  invalidAttachment: (message = "One of the files can't be used here. It may still be uploading — please try again in a moment.") =>
    new ApiError(HttpStatus.UNPROCESSABLE_ENTITY, ErrorCodes.INVALID_ATTACHMENT, message),
  mediaNotFound: () => new ApiError(HttpStatus.NOT_FOUND, ErrorCodes.MEDIA_NOT_FOUND, "We couldn't find that photo, video or recording."),
  notFound: (message = "We couldn't find what you were looking for.") =>
    new ApiError(HttpStatus.NOT_FOUND, ErrorCodes.NOT_FOUND, message),
  forbidden: (message = "You don't have permission to do that.") =>
    new ApiError(HttpStatus.FORBIDDEN, ErrorCodes.FORBIDDEN, message),
  unauthenticated: (message = 'Please sign in to continue.') =>
    new ApiError(HttpStatus.UNAUTHORIZED, ErrorCodes.UNAUTHENTICATED, message),
  validation: (field: string, message: string) =>
    new ApiError(HttpStatus.BAD_REQUEST, ErrorCodes.VALIDATION_FAILED, message, [{ field, message }]),
  rateLimited: (message = "That's a few too many tries. Please wait a moment and try again.") =>
    new ApiError(HttpStatus.TOO_MANY_REQUESTS, ErrorCodes.RATE_LIMITED, message),
};
