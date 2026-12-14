import type { Game } from "./types.js";
import { elephantMigrationCopies } from "./tribes.js";

export const historicalMigration = (g: Game) =>
  g.revision < (g.migrationRulesFrom ?? 0);

/** Validate the whole redistribution before moving any Settlement. */
export function migrationPlan(
  g: Game,
  ids: string[],
  requested: Record<string, number[]> = {},
) {
  const count = historicalMigration(g) ? 1 : 2;
  const check = (valid: unknown, message: string) => {
    if (!valid) throw Error(message);
  };
  check(
    ids.length === count && new Set(ids).size === count,
    count === 1
      ? "Choose one face-up system."
      : "Choose exactly two different face-up systems.",
  );
  const systems = ids.map((id) => {
    const s = g.systems.find((s) => s.id === id);
    if (!s?.revealed) throw Error("Choose face-up systems only.");
    return s;
  });
  const planets = systems.flatMap((s) => s.planets);
  check(
    Object.keys(requested).every((id) => planets.some((p) => p.id === id)),
    "Choose planets in the selected systems only.",
  );
  const totals = g.players.map((player) =>
    planets.reduce((n, p) => n + p.owners[player.id], 0),
  );
  const actual = g.players.map(() => 0);
  const placements: Record<string, number[]> = {};
  for (const planet of planets) {
    const owners = requested[planet.id] ?? planet.owners;
    check(
      Array.isArray(owners) && owners.length === g.players.length,
      "Preserve every player's Settlement ownership.",
    );
    owners.forEach((n, id) => {
      check(
        Number.isInteger(n) &&
          n >= 0 &&
          n <= (g.config.edition === "expansion" ? 50 : 40),
        `Settlement counts must be whole numbers from 0 to ${g.config.edition === "expansion" ? 50 : 40}.`,
      );
      check(
        elephantMigrationCopies(g) ||
          !g.activeEvent?.ignore?.includes(id) ||
          n === planet.owners[id],
        "Elephants opting out keep their Settlements in place.",
      );
      actual[id] += n;
    });
    const allowed =
      planet.capacity +
      (owners.some(
        (n, id) => n > 0 && g.players[id].techs.includes("tech.arcologies"),
      )
        ? 1
        : 0);
    check(
      owners.reduce((a, b) => a + b, 0) <= (planet.blocked ? 0 : allowed) ||
        owners.every((n, id) => n === planet.owners[id]),
      "These Settlements exceed planet capacity.",
    );
    placements[planet.id] = owners.slice();
  }
  check(
    totals.every((n, id) => n === actual[id]),
    count === 1
      ? "Preserve each player's total Settlements in the selected system."
      : "Preserve each player's total Settlements across both selected systems.",
  );
  return { systems, totals, placements };
}
