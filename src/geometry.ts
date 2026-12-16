import { ART } from "./content.js";
import type { System } from "./types.js";

export interface Point {
  x: number;
  y: number;
}
export interface Space extends Point {
  radiusX: number;
  radiusY: number;
}
export const HEX_WIDTH = Math.sqrt(3) * 100;
export const WARP_WIDTH = 36;
export const WARP_HEIGHT =
  (WARP_WIDTH * ART.features.warp.height) / ART.features.warp.width;
const hexInset = (y: number) =>
  y < 0.25 ? 0.5 - 2 * y : y > 0.75 ? 2 * y - 1.5 : 0;
export function rotatePoint(x: number, y: number, rotation: number): Point {
  const angle = (rotation * Math.PI) / 3,
    px = (x - 0.5) * HEX_WIDTH,
    py = (y - 0.5) * 200,
    cosine = Math.cos(angle),
    sine = Math.sin(angle);
  return {
    x: px * cosine - py * sine,
    y: px * sine + py * cosine,
  };
}
export function obstacles(s: System): Space[] {
  const art = ART.systems[s.template];
  return [
    ...s.planets.map((p, i) => ({
      x: p.x,
      y: p.y,
      radiusX: art.planets[i]?.radiusX ?? 0.09,
      radiusY: art.planets[i]?.radiusY ?? 0.078,
    })),
    { ...art.sun },
    ...art.fixedBlackHoles.map((p) => ({
      ...p,
      radiusX: 13 / HEX_WIDTH,
      radiusY: 13 / 200,
    })),
    ...(art.fixedWarps as Space[]),
    { x: 0.5, y: 0.085, radiusX: 0.4, radiusY: 0.04 },
  ];
}
export function findOpenSpace(
  s: System,
  width: number,
  height: number,
  occupied: Space[] = [],
): Point {
  const blocks = [...obstacles(s), ...occupied];
  let best = { x: 0.5, y: 0.8 },
    bestScore = -Infinity;
  for (let y = 0.14; y <= 0.88; y += 0.035) {
    const top = y - height / 2,
      bottom = y + height / 2,
      inset = Math.max(hexInset(top), hexInset(bottom)),
      minX = inset + 0.025,
      maxX = 1 - inset - 0.025;
    for (let x = 0.1; x <= 0.9; x += 0.035) {
      const left = x - width / 2,
        right = x + width / 2;
      if (!(left > minX && left < maxX && right > minX && right < maxX))
        continue;
      let clearance = Infinity;
      for (const p of blocks)
        clearance = Math.min(
          clearance,
          Math.hypot(
            (x - p.x) / (p.radiusX + width / 2),
            (y - p.y) / (p.radiusY + height / 2),
          ),
        );
      const score = clearance - Math.abs(y - 0.66) * 0.025;
      if (score > bestScore) {
        best = { x, y };
        bestScore = score;
      }
    }
  }
  return best;
}
export function fleetPositions(s: System): Point[] {
  // Public pieces in an unexplored system must not use its hidden planet geometry.
  if (!s.revealed && s.ships.some((n) => n > 0))
    return fleetPositions({
      ...s,
      revealed: true,
      template: "system.asimov",
      planets: [],
      extraWarp: false,
      extraHoles: 0,
    });
  const layout = featureLayout(s);
  const fleetKey = `${layout.key}:${s.ships.map((n) => Number(n > 0)).join("")}`;
  const cached = recall(fleetCache, fleetKey);
  if (cached) return cached;
  const holes = layout.holes;
  const occupied: Space[] = holes.map((p) => ({
    ...p,
    radiusX: p.radius / HEX_WIDTH,
    radiusY: p.radius / 200,
  }));
  const warp = layout.warp;
  if (warp)
    occupied.push({
      ...warp,
      radiusX: WARP_WIDTH / 2 / HEX_WIDTH,
      radiusY: WARP_HEIGHT / 400,
    });
  const fleets = s.ships.map((n) => {
    if (!n) return { x: 0, y: 0 };
    const p = findOpenSpace(s, 0.19, 0.1, occupied);
    occupied.push({ ...p, radiusX: 0.105, radiusY: 0.06 });
    return p;
  });
  remember(fleetCache, fleetKey, fleets, 128);
  return fleets;
}

export function warpPosition(s: System): Point | null {
  return featureLayout(s).warp;
}

export function blackHolePositions(s: System): (Point & { radius: number })[] {
  return featureLayout(s).holes;
}

interface Layout {
  key: string;
  holes: (Point & { radius: number })[];
  warp: Point | null;
}
// Reuse derived coordinates across cloned game updates and identical Mirror homes.
// Bound both caches; no System, game, player or private choice is retained.
const layoutCache = new Map<string, Layout>();
const fleetCache = new Map<string, Point[]>();
function recall<T>(cache: Map<string, T>, key: string): T | undefined {
  const value = cache.get(key);
  if (value !== undefined) {
    cache.delete(key);
    cache.set(key, value);
  }
  return value;
}
function remember<T>(
  cache: Map<string, T>,
  key: string,
  value: T,
  limit: number,
) {
  cache.set(key, value);
  if (cache.size > limit) cache.delete(cache.keys().next().value!);
}
function featureLayout(s: System): Layout {
  // Coordinates/features determine free space. Settlement ownership and rotation do not.
  const key = JSON.stringify([
    s.template,
    s.extraHoles,
    s.extraWarp,
    s.planets.map((p) => [p.x, p.y, p.blocked]),
  ]);
  const cached = recall(layoutCache, key);
  if (cached) return cached;
  const holes = calculateBlackHoles(s);
  const warp = s.extraWarp
    ? findOpenSpace(
        s,
        WARP_WIDTH / HEX_WIDTH,
        WARP_HEIGHT / 200,
        holes.map((p) => ({
          ...p,
          radiusX: p.radius / HEX_WIDTH,
          radiusY: p.radius / 200,
        })),
      )
    : null;
  const layout: Layout = { key, holes, warp };
  remember(layoutCache, key, layout, 64);
  return layout;
}
function calculateBlackHoles(s: System): (Point & { radius: number })[] {
  const art = ART.systems[s.template];
  const fixed = art.fixedBlackHoles.map((p) => ({
    x: p.x,
    y: p.y,
    radius: 13,
  }));
  const blocked = s.planets
    .filter((p) => p.blocked)
    .map((p) => {
      const index = s.planets.indexOf(p);
      return {
        x: p.x,
        y: p.y,
        radius: (art.planets[index]?.radiusX ?? 0.09) * HEX_WIDTH,
      };
    });
  const placed = [...fixed, ...blocked];
  for (let i = 0; i < Math.max(0, (s.extraHoles ?? 0) - blocked.length); i++) {
    const p = findOpenSpace(
      s,
      0.16,
      0.14,
      placed.map((p) => ({
        ...p,
        radiusX: p.radius / HEX_WIDTH,
        radiusY: p.radius / 200,
      })),
    );
    placed.push({ ...p, radius: 13 });
  }
  return placed;
}
