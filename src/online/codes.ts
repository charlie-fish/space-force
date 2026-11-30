import words from "./rulebook-words.json" with { type: "json" };

/** Vocabulary extracted from Space Force rules v1.80, not arbitrary passwords. */
export const RULEBOOK_WORDS: readonly string[] = words;
const vocabulary = new Set(words);
const initialWords = {
  room: words.filter((_, index) => index % 2 === 0),
  recovery: words.filter((_, index) => index % 2 !== 0),
};
export function normalizeCode(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .split(/[\s-]+/)
    .join("-");
}
export function isWordCode(value: string): boolean {
  const parts = value.split("-");
  return (
    (parts.length === 3 || parts.length === 4) &&
    parts.every((word) => vocabulary.has(word))
  );
}
export function wordCode(kind: "room" | "recovery" = "recovery"): string {
  const result: string[] = [],
    range = 0x100000000;
  while (result.length < 3) {
    // The first-word pools keep public invitations distinct from private keys.
    const pool = result.length ? words : initialWords[kind];
    const limit = range - (range % pool.length);
    const value = crypto.getRandomValues(new Uint32Array(1))[0];
    if (value < limit) result.push(pool[value % pool.length]);
  }
  return result.join("-");
}
