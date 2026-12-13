import type { ComputerDifficulty } from "./types.js";

/** Persisted easier/harder values remain compatible with existing seats and saves. */
export const computerLabel = (difficulty: ComputerDifficulty = "easier") =>
  difficulty === "ultron"
    ? "Computer (Ultron)"
    : difficulty === "harder"
      ? "Computer (Skynet)"
      : "Computer (HAL)";
