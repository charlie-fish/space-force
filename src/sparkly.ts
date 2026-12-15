import { sparklyFlow } from "./rocket-trace.js";
import type { SparklyTrace } from "./rocket-trace.js";
import type { Command, Game, Player } from "./types.js";
import { hasAnimal } from "./tribes.js";

export function rocketZones(g: Game, p: Player): Record<string, number> {
  return {
    reserve: p.reserve,
    credits: p.credits,
    invested: p.invested,
    ...Object.fromEntries(p.techs.map((id) => [`tech:${id}`, 1])),
    ...Object.fromEntries(
      g.systems
        .filter((s) => s.ships[p.id] > 0)
        .map((s) => [`ships:${s.id}`, s.ships[p.id]]),
    ),
    ...Object.fromEntries(
      g.systems.flatMap((s) =>
        s.planets
          .filter((q) => q.owners[p.id] > 0)
          .map((q) => [`settlements:${q.id}`, q.owners[p.id]]),
      ),
    ),
  };
}
export function sparklyZoneName(g: Game, zone: string) {
  if (!zone.includes(":")) return zone[0].toUpperCase() + zone.slice(1);
  const [kind, id] = [
    zone.slice(0, zone.indexOf(":")),
    zone.slice(zone.indexOf(":") + 1),
  ];
  if (kind === "tech")
    return `Tech · ${id.replace("tech.", "").replaceAll("-", " ")}`;
  const s = g.systems.find(
    (s) => s.id === id || s.planets.some((p) => p.id === id),
  );
  return `${kind === "ships" ? "Ships" : "Settlements"} · ${s?.name ?? s?.template.replace("system.", "") ?? id}${kind === "settlements" ? ` · planet ${(s?.planets.findIndex((p) => p.id === id) ?? 0) + 1}` : ""}`;
}
/** Counts are committed first. This decision selects physical rocket colours only. */
export function reconcileSparkly(
  before: Game,
  g: Game,
  command: Command,
  flow?: SparklyTrace,
) {
  if (
    command.type === "sparkly" ||
    g.pending?.kind === "sparkly" ||
    (before.phase === "homes" && before.expansion?.stage !== "ready")
  )
    return;
  const p = g.players.find((p) => hasAnimal(g, p.id, "tortoises"));
  if (!p || !flow?.steps.length) return;
  const placement = sparklyFlow(flow);
  if (!placement)
    throw Error(
      "Sparkly rocket transfers must preserve all five physical rockets.",
    );
  p.sparkly = placement;
  const touched = new Set(
    flow.steps.flatMap((step) => [
      ...Object.keys(step.out),
      ...Object.keys(step.into),
    ]),
  );
  const bounds: Record<string, { min: number; max: number }> = {};
  for (const zone of new Set([...Object.keys(flow.counts), ...touched])) {
    if (!touched.has(zone)) {
      bounds[zone] = { min: placement[zone] ?? 0, max: placement[zone] ?? 0 };
      continue;
    }
    const maximum = sparklyFlow(flow, undefined, zone, true),
      minimum = sparklyFlow(flow, undefined, zone, false);
    if (!maximum || !minimum) throw Error("Invalid sparkly rocket transfer.");
    bounds[zone] = { min: minimum[zone] ?? 0, max: maximum[zone] ?? 0 };
  }
  if (Object.values(bounds).some((v) => v.min !== v.max)) {
    const restore = {
      ...(g.phase === "finished" ? { phase: g.phase } : {}),
      turn: g.turn,
      pending: g.pending,
      context: g.context,
    };
    if (g.phase === "finished") g.phase = before.phase;
    g.pending = { kind: "sparkly", owner: p.id, bounds, flow, restore };
    g.turn = p.id;
    g.context = null;
  }
}
export function chooseSparkly(g: Game, placements: Record<string, number>) {
  if (g.pending?.kind !== "sparkly")
    throw Error("No sparkly rocket choice is pending.");
  const pending = g.pending;
  if (Object.keys(placements).some((z) => !pending.bounds[z]))
    throw Error("Choose sparkly rockets within the committed transfer limits.");
  if (Object.values(placements).reduce((a, b) => a + b, 0) !== 5)
    throw Error("Allocate exactly five sparkly rockets.");
  for (const [zone, { min, max }] of Object.entries(pending.bounds)) {
    const n = placements[zone] ?? 0;
    if (!Number.isInteger(n) || n < min || n > max)
      throw Error(
        "Choose sparkly rockets within each location’s available limits.",
      );
  }
  if (pending.flow && !sparklyFlow(pending.flow, placements))
    throw Error(
      "These colours cannot follow the committed rocket transfers. Choose rockets that can move from their original locations.",
    );
  g.players[pending.owner].sparkly = Object.fromEntries(
    Object.entries(placements).filter(([, n]) => n),
  );
  Object.assign(g, pending.restore);
}
