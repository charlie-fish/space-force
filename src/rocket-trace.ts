import type { Command, Game } from "./types.js";
import { rocketZones } from "./sparkly.js";
export interface RocketTransfer {
  out: Record<string, number>;
  into: Record<string, number>;
  protected: string[];
}
export interface SparklyTrace {
  counts: Record<string, number>;
  blue: Record<string, number>;
  steps: RocketTransfer[];
}
/** Observe only the Tortoise's physical inventory. Nothing is added to Base games. */
export function traceRockets(raw: Game, command: Command) {
  const p = raw.players.find((p) => p.tribe?.animal === "tortoises");
  const flow: SparklyTrace = {
    counts: p ? rocketZones(raw, p) : {},
    blue: { ...p?.sparkly },
    steps: [],
  };
  if (!p || raw.phase === "homes") return { game: raw, flow };
  const id = p.id,
    cache = new WeakMap<object, object>();
  let group: RocketTransfer = { out: {}, into: {}, protected: [] },
    balance = 0;
  const record = (zone: string, delta: number) => {
    if (!delta) return;
    const field = delta < 0 ? group.out : group.into;
    field[zone] = (field[zone] ?? 0) + Math.abs(delta);
    balance += delta;
    if (
      delta < 0 &&
      raw.context?.kind === "attack" &&
      (zone.startsWith("ships:") || zone.startsWith("settlements:"))
    )
      group.protected.push(zone);
    if (balance === 0) {
      flow.steps.push(group);
      group = { out: {}, into: {}, protected: [] };
    }
  };
  const validate = () => {
    const counts = { ...flow.counts };
    for (const step of flow.steps) {
      const outgoing = Object.values(step.out).reduce((a, b) => a + b, 0),
        incoming = Object.values(step.into).reduce((a, b) => a + b, 0);
      if (outgoing !== incoming)
        throw Error("An expansion rocket transfer was not conserved.");
      for (const z of new Set([
        ...Object.keys(step.out),
        ...Object.keys(step.into),
      ])) {
        if ((step.out[z] ?? 0) > (counts[z] ?? 0))
          throw Error("A rocket transfer exceeds its physical source.");
        counts[z] = (counts[z] ?? 0) - (step.out[z] ?? 0) + (step.into[z] ?? 0);
      }
    }
    const actual = rocketZones(raw, p);
    for (const z of new Set([...Object.keys(counts), ...Object.keys(actual)]))
      if ((counts[z] ?? 0) !== (actual[z] ?? 0))
        throw Error("An expansion rocket transfer was not recorded.");
  };
  let techs = p.techs.slice();
  const recordTechs = () => {
    for (const t of techs) if (!p.techs.includes(t)) record(`tech:${t}`, -1);
    for (const t of p.techs) if (!techs.includes(t)) record(`tech:${t}`, 1);
    techs = p.techs.slice();
  };
  const migration =
    command.type === "eventChoice" &&
    raw.eventFlow?.event === "event.migration";
  const wrap = <T extends object>(value: T, path: string[]): T => {
    if (cache.has(value)) return cache.get(value) as T;
    const proxy = new Proxy(value, {
      get(target, key, receiver) {
        const result = Reflect.get(target, key, receiver);
        return result && typeof result === "object"
          ? wrap(result, [...path, String(key)])
          : result;
      },
      set(target, key, next, receiver) {
        const k = String(key),
          previous = Reflect.get(target, key, receiver);
        const result = Reflect.set(target, key, next, receiver),
          where = [...path, k];
        if (where[0] === "players" && Number(where[1]) === id) {
          if (
            where.length === 3 &&
            ["reserve", "credits", "invested"].includes(k)
          )
            record(k, Number(next) - Number(previous));
          if (
            (where[2] === "techs" && k === "length") ||
            (where.length === 3 && k === "techs")
          )
            recordTechs();
        }
        if (where[0] === "systems") {
          const s = raw.systems[Number(where[1])];
          if (where[2] === "ships" && where.length === 4 && Number(k) === id)
            record(`ships:${s.id}`, Number(next) - Number(previous));
          if (where[2] === "planets" && !migration) {
            const q = s.planets[Number(where[3])];
            if (where[4] === "owners" && where.length === 6 && Number(k) === id)
              record(`settlements:${q.id}`, Number(next) - Number(previous));
            if (where.length === 5 && k === "owners")
              record(
                `settlements:${q.id}`,
                (next as number[])[id] - (previous as number[])[id],
              );
          }
        }
        return result;
      },
    });
    cache.set(value, proxy);
    return proxy;
  };
  // Limit proxying to inventory trees; continuations and saves remain ordinary serialisable objects.
  const game = new Proxy(raw, {
    get(target, key, receiver) {
      const result = Reflect.get(target, key, receiver);
      return key === "players" || key === "systems"
        ? wrap(result, [String(key)])
        : result;
    },
  });
  if (migration) {
    const zones = raw.systems
      .filter((s) => command.systems?.includes(s.id))
      .flatMap((s) => s.planets.map((q) => `settlements:${q.id}`));
    return {
      game,
      flow,
      finish() {
        const after = rocketZones(raw, p);
        flow.steps.push({
          out: Object.fromEntries(zones.map((z) => [z, flow.counts[z] ?? 0])),
          into: Object.fromEntries(zones.map((z) => [z, after[z] ?? 0])),
          protected: [],
        });
        validate();
      },
    };
  }
  return {
    game,
    flow,
    finish() {
      if (balance !== 0)
        throw Error("An expansion rocket transfer was not conserved.");
      validate();
    },
  };
}
interface Edge {
  to: number;
  reverse: number;
  capacity: number;
  cost: number;
  original: number;
}
/** Five-unit flow through chronological transfers, retaining physical rocket identity. */
export function sparklyFlow(
  trace: SparklyTrace,
  requested?: Record<string, number>,
  target?: string | ((zone: string) => number),
  maximum = true,
  preserve?: Record<string, number>,
) {
  const zones = [
    ...new Set([
      ...Object.keys(trace.counts),
      ...trace.steps.flatMap((s) => [
        ...Object.keys(s.out),
        ...Object.keys(s.into),
      ]),
    ]),
  ];
  const graph: Edge[][] = [];
  const node = () => {
    graph.push([]);
    return graph.length - 1;
  };
  const edge = (a: number, b: number, capacity: number, cost = 0) => {
    const e: Edge = {
      to: b,
      reverse: graph[b].length,
      capacity,
      cost,
      original: capacity,
    };
    graph[a].push(e);
    graph[b].push({
      to: a,
      reverse: graph[a].length - 1,
      capacity: 0,
      cost: -cost,
      original: 0,
    });
    return e;
  };
  const source = node(),
    sink = node();
  let layer = Object.fromEntries(zones.map((z) => [z, node()]));
  for (const z of zones) edge(source, layer[z], trace.blue[z] ?? 0);
  const counts = { ...trace.counts };
  for (const step of trace.steps) {
    const next = Object.fromEntries(zones.map((z) => [z, node()])),
      hub = node();
    for (const z of zones) {
      const out = step.out[z] ?? 0,
        into = step.into[z] ?? 0;
      edge(layer[z], next[z], Math.max(0, (counts[z] ?? 0) - out));
      if (out && !step.protected.includes(z)) edge(layer[z], hub, out);
      if (into) edge(hub, next[z], into);
      counts[z] = (counts[z] ?? 0) - out + into;
    }
    layer = next;
  }
  const ends = Object.fromEntries(
    zones.map((z) => {
      const capacity = requested
        ? (requested[z] ?? 0)
        : Math.min(5, counts[z] ?? 0);
      const cost =
        typeof target === "function"
          ? -target(z)
          : z === target
            ? maximum
              ? -1
              : 1
            : 0;
      // UI edits can favour keeping existing assignments. The default graph and
      // its tie order stay unchanged for rules, replay and computer decisions.
      const keep = Math.min(capacity, Math.max(0, preserve?.[z] ?? 0));
      return [
        z,
        keep
          ? [
              edge(layer[z], sink, keep, cost - 1),
              edge(layer[z], sink, capacity - keep, cost),
            ]
          : [edge(layer[z], sink, capacity, cost)],
      ];
    }),
  );
  let total = 0;
  while (total < 5) {
    const distances = graph.map(() => Infinity),
      previous: ({ node: number; edge: number } | undefined)[] = graph.map(
        () => undefined,
      ),
      queued = graph.map(() => false),
      queue = [source];
    distances[source] = 0;
    queued[source] = true;
    for (let at = 0; at < queue.length; at++) {
      const from = queue[at];
      queued[from] = false;
      graph[from].forEach((e, i) => {
        if (e.capacity > 0 && distances[e.to] > distances[from] + e.cost) {
          distances[e.to] = distances[from] + e.cost;
          previous[e.to] = { node: from, edge: i };
          if (!queued[e.to]) {
            queued[e.to] = true;
            queue.push(e.to);
          }
        }
      });
    }
    if (!previous[sink]) return null;
    let amount = 5 - total;
    for (let n = sink; n !== source; ) {
      const p = previous[n]!;
      amount = Math.min(amount, graph[p.node][p.edge].capacity);
      n = p.node;
    }
    for (let n = sink; n !== source; ) {
      const p = previous[n]!,
        e = graph[p.node][p.edge];
      e.capacity -= amount;
      graph[n][e.reverse].capacity += amount;
      n = p.node;
    }
    total += amount;
  }
  return Object.fromEntries(
    zones
      .map((z) => [z, ends[z].reduce((n, e) => n + e.original - e.capacity, 0)])
      .filter(([, n]) => n),
  );
}
