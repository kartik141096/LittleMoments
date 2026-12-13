import { registerDecorator, ValidationOptions } from 'class-validator';
import { isValidIsoDate } from '@little-moments/shared';

/** `YYYY-MM-DD` that is a real calendar date. */
export function IsIsoDate(options?: ValidationOptions) {
  return (object: object, propertyName: string) =>
    registerDecorator({
      name: 'isIsoDate',
      target: object.constructor,
      propertyName,
      options: { message: 'Please choose a valid date (YYYY-MM-DD).', ...options },
      validator: { validate: (v: unknown) => typeof v === 'string' && isValidIsoDate(v) },
    });
}

/** Trims strings; turns blank strings into null (so "clearing" a field works). */
export const trimToNull = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  const t = value.trim();
  return t.length ? t : null;
};
