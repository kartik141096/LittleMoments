import { TAG_MAX_LENGTH } from './constants';

/** Normalise a tag for uniqueness: trimmed, lower-cased, inner whitespace collapsed to '-'. */
export function tagSlug(name: string): string {
  return name
    .normalize('NFKC')
    .trim()
    .toLowerCase()
    .replace(/^#+/, '')
    .replace(/\s+/g, '-')
    .replace(/[^\p{L}\p{N}-]/gu, '')
    .slice(0, TAG_MAX_LENGTH);
}

/** Clean display name for a tag. */
export function tagDisplayName(name: string): string {
  return name.normalize('NFKC').trim().replace(/^#+/, '').replace(/\s+/g, ' ').slice(0, TAG_MAX_LENGTH);
}
