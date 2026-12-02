/** Letters that Unicode decomposition does not fold (NFD only strips combining marks). */
const FOLDS: Readonly<Record<string, string>> = {
  ß: 'ss',
  æ: 'ae',
  œ: 'oe',
  ø: 'o',
  ł: 'l',
  đ: 'd',
  ð: 'd',
  þ: 'th',
};

/**
 * The one normalizer for search text (ADR-0006): used when storing `name_search` / `name_key`
 * and when normalizing a user's query, so the two can only agree.
 * Lowercase, accent-insensitive, apostrophes dropped, every other run of punctuation/space → one space.
 */
export function normalizeSearchText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[ßæœøłđðþ]/g, (char) => FOLDS[char] ?? char)
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}
