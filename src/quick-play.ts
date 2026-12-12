import { createGame } from "./engine.js";

/** Shuffle complete seats so names and controller types always stay together. */
export function createQuickGame(opponents = 2, random = Math.random) {
  if (!Number.isInteger(opponents) || opponents < 1 || opponents > 6)
    throw new RangeError("Choose one to six computer opponents.");
  const seats: { name: string; computer: boolean; skynet: boolean }[] = [
    { name: "Human Player", computer: false, skynet: false },
    ...Array.from({ length: Math.ceil(opponents / 2) }, (_, i) => ({
      name: `Skynet ${i + 1}`,
      computer: true,
      skynet: true,
    })),
    ...Array.from({ length: Math.floor(opponents / 2) }, (_, i) => ({
      name: `HAL ${i + 1}`,
      computer: true,
      skynet: false,
    })),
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
      computerPlayers: seats.flatMap((seat, i) => (seat.computer ? [i] : [])),
      harderComputerPlayers: seats.flatMap((seat, i) =>
        seat.skynet ? [i] : [],
      ),
    },
  );
}
