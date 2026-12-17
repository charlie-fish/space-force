import { createGame } from "./engine.js";
import { computerName } from "./computer-labels.js";
import type { ComputerDifficulty } from "./types.js";

/** Shuffle complete seats so names and controller types always stay together. */
export function createQuickGame(opponents = 2, random = Math.random) {
  if (!Number.isInteger(opponents) || opponents < 1 || opponents > 6)
    throw new RangeError("Choose one to six computer opponents.");
  const difficulties: ComputerDifficulty[] = ["easier", "harder", "ultron"],
    counts = { easier: 0, harder: 0, ultron: 0 };
  const seats: { name: string; difficulty?: ComputerDifficulty }[] = [
    { name: "Human Player" },
    ...Array.from({ length: opponents }, () => {
      const difficulty = difficulties[Math.floor(random() * difficulties.length)];
      return { name: computerName(difficulty, ++counts[difficulty]), difficulty };
    }),
  ];
  for (let i = seats.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [seats[i], seats[j]] = [seats[j], seats[i]];
  }
  return createGame(
    seats.length,
    Math.floor(random() * 0x100000000),
    seats.map((seat) => seat.name),
    {
      scenario: "standard",
      homeSystems: "normal",
      techPreset: "random",
      events: "full",
      eventBatch: "standard",
      actionMode: "normal",
      computerPlayers: seats.flatMap((seat, i) => (seat.difficulty ? [i] : [])),
      harderComputerPlayers: seats.flatMap((seat, i) =>
        seat.difficulty === "harder" ? [i] : [],
      ),
      ultronComputerPlayers: seats.flatMap((seat, i) =>
        seat.difficulty === "ultron" ? [i] : [],
      ),
    },
  );
}
