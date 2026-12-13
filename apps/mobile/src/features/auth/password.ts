import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '@little-moments/shared';

export type PasswordStrength = 'empty' | 'short' | 'fair' | 'good' | 'strong';

export function passwordStrength(pw: string): PasswordStrength {
  if (!pw) return 'empty';
  if (pw.length < PASSWORD_MIN_LENGTH) return 'short';
  let variety = 0;
  if (/[a-z]/.test(pw)) variety += 1;
  if (/[A-Z]/.test(pw)) variety += 1;
  if (/\d/.test(pw)) variety += 1;
  if (/[^A-Za-z0-9]/.test(pw)) variety += 1;
  if (pw.length >= 16 || (pw.length >= 12 && variety >= 3)) return 'strong';
  if (variety >= 2) return 'good';
  return 'fair';
}

export function passwordHint(pw: string): string {
  switch (passwordStrength(pw)) {
    case 'empty':
      return `At least ${PASSWORD_MIN_LENGTH} characters. A short phrase is easy to remember.`;
    case 'short':
      return `${PASSWORD_MIN_LENGTH - pw.length} more character${PASSWORD_MIN_LENGTH - pw.length === 1 ? '' : 's'} to go.`;
    case 'fair':
      return 'Long enough. Mixing in numbers or symbols makes it stronger.';
    case 'good':
      return 'Good password.';
    case 'strong':
      return 'Strong password.';
  }
}

export function passwordError(pw: string): string | null {
  if (pw.length < PASSWORD_MIN_LENGTH) return `Please use at least ${PASSWORD_MIN_LENGTH} characters.`;
  if (pw.length > PASSWORD_MAX_LENGTH) return `Please use at most ${PASSWORD_MAX_LENGTH} characters.`;
  return null;
}

export function isPlausibleEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}
