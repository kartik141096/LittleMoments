import { HttpStatus, ValidationError, ValidationPipe } from '@nestjs/common';
import { ErrorCodes } from '@little-moments/shared';
import { ApiError, ErrorDetail } from './api-error';

function flatten(errors: ValidationError[], parent = ''): ErrorDetail[] {
  const out: ErrorDetail[] = [];
  for (const e of errors) {
    const field = parent ? `${parent}.${e.property}` : e.property;
    if (e.constraints) {
      // One message per field is friendlier than a list of every failed rule.
      const message = Object.values(e.constraints)[0];
      out.push({
        field,
        message: message.includes('should not exist') ? `“${field}” isn't something we recognise here.` : message,
      });
    }
    if (e.children?.length) out.push(...flatten(e.children, field));
  }
  return out;
}

export function createValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    transformOptions: { enableImplicitConversion: false },
    exceptionFactory: (errors) =>
      new ApiError(
        HttpStatus.BAD_REQUEST,
        ErrorCodes.VALIDATION_FAILED,
        'Some details need another look.',
        flatten(errors),
      ),
  });
}
