import type { Game } from "./types.js";
let sessionStarts = 0;

/** Start with alternatives until a full third is available. At every prefix,
 * neither preferred group exceeds floor(starts / 3). */
export function lionRotationForStart(previousStarts: number): 0 | 1 | 2 {
  const n =
    Number.isSafeInteger(previousStarts) && previousStarts >= 0
      ? previousStarts
      : 0;
  return n % 3 === 2 ? 0 : n >= 4 && n % 3 === 1 ? 1 : 2;
}

/** Local expansion bookkeeping only; persist the public choice in the game so
 * reloads/replays never spend the rotation again or depend on hidden RNG. */
export function assignLionRotation(
  g: Game,
  storage?: Pick<Storage, "getItem" | "setItem">,
) {
  if (
    g.config.edition !== "expansion" ||
    g.config.ultronLionRotation !== undefined ||
    !g.players.some(
      (p) =>
        p.tribe?.animal === "lions" &&
        g.config.computerPlayers?.includes(p.id) &&
        g.config.ultronComputerPlayers?.includes(p.id),
    )
  )
    return;
  let previous = sessionStarts;
  try {
    previous = Number(storage?.getItem("ultron-lion-starts") ?? sessionStarts);
  } catch {
    /* Session-only play remains available. */
  }
  if (!Number.isSafeInteger(previous) || previous < 0) previous = 0;
  g.config.ultronLionRotation = lionRotationForStart(previous);
  sessionStarts = previous + 1;
  try {
    storage?.setItem("ultron-lion-starts", String(previous + 1));
  } catch {
    /* Choice is still saved with the game. */
  }
}
