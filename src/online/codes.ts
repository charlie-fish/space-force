import words from "./rulebook-words.json" with { type: "json" };

/** Vocabulary extracted from Space Force rules v1.80, not arbitrary passwords. */
export const RULEBOOK_WORDS: readonly string[] = words;
const vocabulary = new Set(words);
export function normalizeCode(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .split(/[\s-]+/)
    .join("-");
}
export function isWordCode(value: string): boolean {
  const parts = value.split("-");
  return parts.length === 4 && parts.every((word) => vocabulary.has(word));
}
export function wordCode(): string {
  const result: string[] = [],
    range = 0x100000000;
  const limit = range - (range % words.length);
  while (result.length < 4) {
    const value = crypto.getRandomValues(new Uint32Array(1))[0];
    if (value < limit) result.push(words[value % words.length]);
  }
  return result.join("-");
}
