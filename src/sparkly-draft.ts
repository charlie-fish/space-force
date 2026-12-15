import { sparklyFlow } from "./rocket-trace.js";
import type { Game } from "./types.js";

/** Change colours only, keeping all five rockets on legal transfer paths. */
export function adjustSparklyDraft(
  pending: Extract<NonNullable<Game["pending"]>, { kind: "sparkly" }>,
  current: Record<string, number>,
  zone: string,
  amount: number,
): Record<string, number> {
  const bound = pending.bounds[zone];
  if (!bound || bound.min === bound.max || !Number.isFinite(amount))
    return current;
  const desired = Math.max(bound.min, Math.min(bound.max, Math.floor(amount)));
  if (desired === (current[zone] ?? 0)) return current;
  if (pending.flow) {
    const caps = Object.fromEntries(
      Object.entries(pending.bounds).map(([z, v]) => [
        z,
        z === zone ? desired : v.max,
      ]),
    );
    // Pin the edited amount, prefer preserving other locations, and let Reserve
    // absorb the difference. If Reserve is fixed, rebalance movable locations.
    const next = sparklyFlow(
      pending.flow,
      caps,
      (z) => (z === zone ? 100 : 0),
      true,
      { ...current, reserve: 0 },
    );
    return next && (next[zone] ?? 0) === desired ? next : current;
  }
  // Older checkpoints can have bounds without a chronological transfer trace.
  const next = { ...current, [zone]: desired };
  let difference = desired - (current[zone] ?? 0);
  const others = [
    "reserve",
    ...Object.keys(pending.bounds).filter((z) => z !== "reserve"),
  ];
  for (const z of others) {
    if (z === zone || !difference) continue;
    const limit = pending.bounds[z];
    if (!limit) continue;
    const old = next[z] ?? 0;
    const value = Math.max(limit.min, Math.min(limit.max, old - difference));
    next[z] = value;
    difference -= old - value;
  }
  return difference ? current : next;
}
