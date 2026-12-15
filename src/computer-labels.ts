import type { ComputerDifficulty } from "./types.js";

export const computerName = (difficulty: ComputerDifficulty = "easier", number = 1) =>
  `${difficulty === "ultron" ? "Ultron" : difficulty === "harder" ? "Skynet" : "HAL"} ${number}`;

/** Persisted easier/harder values remain compatible with existing seats and saves. */
export const computerLabel = (difficulty: ComputerDifficulty = "easier") =>
  difficulty === "ultron"
    ? "Computer (Ultron)"
    : difficulty === "harder"
      ? "Computer (Skynet)"
      : "Computer (HAL)";
