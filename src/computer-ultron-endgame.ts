import {
  computerObservation,
  computerDecisionOwner,
  chooseComputerCommand,
} from "./computer.js";
import {
  applyCommand,
  assertInvariants,
  isFinalRound,
  scoreGame,
  eligibleTokens,
  purchaseReason,
  purchaseCost,
  sabotageTargets,
  system,
  hasTech,
  canSoylent,
  settlementSpace,
} from "./engine.js";
import { ultronBodyChoices } from "./computer-ultron.js";
import { scoringAttack, rivalWeights } from "./computer-hard.js";
import { copyPosition } from "./computer-search.js";
import { CARD_MAP } from "./content.js";
import { hardTechValue } from "./computer-hard.js";
import { ENGINE_VERSION, GAME_CONTENT } from "./version.js";
import type { ActionChoices, Command, Game, Score, System } from "./types.js";

type Policy = (view: Game) => Command;
export type EndingModel = "mixed" | "hal" | "skynet";
export interface PublicEnding {
  winners: number[];
  scores: Score[];
}
const rank = <T>(xs: readonly T[], value: (x: T) => number) =>
  xs
    .map((x, i) => ({ x, i, v: value(x) }))
    .sort((a, b) => b.v - a.v || a.i - b.i)
    .map((o) => o.x);
const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x));

/** Only the last two own actions, near the end of the final Base round. Private simultaneous
 * frames and older rule boundaries are deliberately left to the published policy.
 */
function eligible(g: Game, baseline: Command) {
  const modern =
    g.config.edition !== "expansion" &&
    g.engine === ENGINE_VERSION &&
    g.content === GAME_CONTENT &&
    !g.pending &&
    (!g.simultaneous || g.phase === "tech") &&
    isFinalRound(g) &&
    g.events.length === 0 &&
    !g.players[g.turn].forfeited &&
    g.players.every((p) => p.unplaced === 0) &&
    !Object.entries(g).some(
      ([k, v]) => /(From|Until)$/.test(k) && typeof v === "number" && v !== 0,
    );
  if (!modern) return false;
  if (g.phase === "tech" && baseline.type === "buy") return true;
  return (
    g.phase === "actions" &&
    g.players[g.turn].used.length >= 2 &&
    g.players[g.turn].used.length <= 3 &&
    g.systems.reduce((n, s) => n + s.tokens.length, 0) >= 1 &&
    g.systems.reduce((n, s) => n + s.tokens.length, 0) <= 6 &&
    baseline.type === "resolve" &&
    system(g, baseline.system).revealed
  );
}

/** A synthetic history-free copy of this player's masked information. No real
 * hidden face, Explore outcome, RNG state, deck order or future choice is supplied.
 * A valid public template fills the validation-only back of unrevealed hexes.
 * Any reveal or random draw invalidates the entire prediction.
 */
function publicPosition(input: Game, model: EndingModel) {
  const g = copy(computerObservation(input, input.turn)),
    own = g.turn;
  const ids = g.players.map((p) => p.id),
    template = g.systems.find((s) => s.revealed)!.template;
  for (const s of g.systems) if (!s.revealed) s.template = template;
  const types = ids.map((id) =>
    id === own
      ? "base"
      : model === "hal"
        ? "hal"
        : model === "skynet"
          ? "skynet"
          : input.config.ultronComputerPlayers?.includes(id)
            ? "base"
            : input.config.harderComputerPlayers?.includes(id) ||
                !input.config.computerPlayers?.includes(id)
              ? "skynet"
              : "hal",
  );
  g.config = {
    ...g.config,
    computerPlayers: ids,
    ultronComputerPlayers: ids.filter((id) => types[id] === "base"),
    harderComputerPlayers: ids.filter((id) => types[id] === "skynet"),
  };
  if (g.phase === "tech") g.simultaneous = undefined;
  g.seed = 0;
  g.rng = 1;
  g.revision = 0;
  g.commands = [];
  g.log = [];
  g.decisions = [];
  return { g, types };
}
function stepPublic(g: Game, owner: number, command: Command): Game {
  const hidden = new Set(g.systems.filter((s) => !s.revealed).map((s) => s.id));
  const tokens = new Set(
    g.systems.flatMap((s) =>
      s.planets.filter((p) => p.explore && !p.exploreFaceUp).map((p) => p.id),
    ),
  );
  const next = applyCommand(g, owner, copy(command));
  if (
    next.rng !== 1 ||
    next.systems.some((s) => hidden.has(s.id) && s.revealed) ||
    next.systems.some((s) =>
      s.planets.some(
        (p) => tokens.has(p.id) && (!p.explore || p.exploreFaceUp),
      ),
    )
  )
    throw Error("Prediction needs unknown information");
  return next;
}

function canBuySomething(g: Game, owner: number) {
  if (
    g.market.some(
      (id) => id !== "tech.sabotage" && !purchaseReason(g, id, owner),
    )
  )
    return true;
  return (
    g.market.includes("tech.sabotage") &&
    sabotageTargets(g, owner).some(
      (target) =>
        !purchaseReason(
          g,
          "tech.sabotage",
          owner,
          false,
          Number(CARD_MAP[target.tech].cost),
          target,
        ),
    )
  );
}

/** Bounded legal continuation using only public-state opponent hypotheses.
 * 'mixed' uses openly declared computer styles; human choices remain hypotheses.
 * A failed, incomplete or information-revealing continuation is never scored.
 */
export function simulatePublicEnding(
  input: Game,
  command: Command,
  base: Policy,
  model: EndingModel = "mixed",
): PublicEnding | null {
  if (!eligible(input, command)) return null;
  try {
    const prepared = publicPosition(input, model);
    let g = prepared.g;
    assertInvariants(g);
    g = stepPublic(g, g.turn, command);
    for (let n = 0; g.phase !== "finished" && n < 128; n++) {
      const owner = computerDecisionOwner(g);
      if (owner === null) return null;
      // Another Ultron may use this challenger on a future main action. Do not
      // pretend its new choice is the frozen policy, and do not recurse.
      if (
        prepared.types[owner] === "base" &&
        owner !== input.turn &&
        !g.pending &&
        ((g.phase === "tech" && canBuySomething(g, owner)) ||
          (g.phase === "actions" && g.players[owner].used.length >= 2))
      )
        return null;
      const view = computerObservation(g, owner);
      const next =
        prepared.types[owner] === "base"
          ? base(view)
          : chooseComputerCommand(view);
      g = stepPublic(g, owner, next);
    }
    if (g.phase !== "finished") return null;
    return { winners: g.winners, scores: g.scores };
  } catch {
    return null;
  }
}
function settle(g: Game, s: System, variant: number): ActionChoices {
  if (!hasTech(g, g.turn, "soylent-green"))
    return ultronBodyChoices(g, s, "settle", Math.min(2, variant));
  const work = copyPosition(g),
    target = system(work, s.id),
    own = g.turn;
  const weights = rivalWeights(g),
    keep = variant === 2 ? 0 : 1;
  const settlements: Record<string, number> = {},
    replacements: Record<string, Record<string, number>> = {};
  let left = s.ships[own];
  const add = (q: System["planets"][number], n: number) => {
    q.owners[own] += n;
    settlements[q.id] = (settlements[q.id] ?? 0) + n;
    left -= n;
  };
  // One foothold per planet gives a point and unlocks later production.
  for (const q of rank(
    target.planets.filter(
      (q) => !q.owners[own] && settlementSpace(work, q) > 0,
    ),
    (q) => 4 + Number(q.owners.reduce((a, b) => a + b, 0) + 1 >= q.capacity),
  )) {
    if (left <= keep) break;
    add(q, 1);
  }
  if (variant === 4) {
    const deficit = target.planets
      .filter((q) => !q.blocked)
      .reduce(
        (n, q) =>
          n + Math.max(0, q.capacity - q.owners.reduce((a, b) => a + b, 0)),
        0,
      );
    if (deficit < left - keep)
      for (const q of target.planets.filter((q) => !q.blocked))
        add(q, Math.max(0, q.capacity - q.owners.reduce((a, b) => a + b, 0)));
  }
  if (canSoylent(g, s, own, settlements)) {
    while (left > keep) {
      const options = target.planets.flatMap((q) =>
        g.players.flatMap((p) => {
          if (p.id === own || !q.owners[p.id]) return [];
          const counts = q.owners[own] ? [q.owners[p.id]] : [1, q.owners[p.id]];
          return [...new Set(counts)]
            .filter((n) => n <= left - keep)
            .map((n) => ({
              q,
              owner: p.id,
              n,
              value:
                (Number(!q.owners[own]) * 4 +
                  Number(n === q.owners[p.id]) * weights[p.id] * 3) /
                n,
            }));
        }),
      );
      const best = rank(options, (o) => o.value)[0];
      if (!best) break;
      const { q, owner, n } = best;
      (replacements[q.id] ??= {})[owner] =
        (replacements[q.id]?.[owner] ?? 0) + n;
      q.owners[owner] -= n;
      q.owners[own] += n;
      left -= n;
      // A larger removal can refund enough Credits to fund a rival's final
      // Tech. Keep a single-target alternative for the score projection.
      if (variant === 1) break;
    }
  }
  // A production-oriented alternative can fill small planets without forcing it.
  if (variant === 0)
    for (const q of rank(
      target.planets.filter((q) => !q.blocked),
      (q) => -Math.max(0, q.capacity - q.owners.reduce((a, b) => a + b, 0)),
    )) {
      const n = Math.max(0, q.capacity - q.owners.reduce((a, b) => a + b, 0));
      if (n && n <= left - keep) add(q, n);
    }
  return { settlements, replacements };
}

/** Public candidate bodies complement the existing move. These never change
 * planning, purchases, bids, or earlier actions. Full validation stays in engine.
 */
export function finalActionCandidates(
  input: Game,
  baseline: Command,
): Command[] {
  const g = computerObservation(input, input.turn);
  if (!eligible(g, baseline) || baseline.type !== "resolve") return [];
  const actions = baseline.slot
    ? [baseline.action]
    : (["move", "settle", "produce", "attack"] as const).filter(
        (a) => !g.players[g.turn].used.includes(a),
      );
  const groups: {
    action: (typeof actions)[number];
    system: string;
    bodies: Command[];
    invest: Command;
    value: number;
  }[] = [];
  const immediate = (c: Command) => {
    try {
      const prepared = publicPosition(g, "mixed"),
        after = stepPublic(prepared.g, g.turn, c),
        scores = scoreGame(after);
      const own = scores.find((s) => s.player === g.turn)!,
        rival = Math.max(
          0,
          ...scores
            .filter(
              (s) => s.player !== g.turn && !g.players[s.player].forfeited,
            )
            .map((s) => s.total),
        );
      return (own.total - rival) * 4 + own.credits * 0.01;
    } catch {
      return -Infinity;
    }
  };
  for (const s of eligibleTokens(g).filter((s) => s.revealed))
    for (const action of actions) {
      const bodies: Command[] = [];
      const make = (choices: ActionChoices): Command => ({
        type: "resolve",
        system: s.id,
        action,
        bank: true,
        ...(baseline.slot ? { slot: baseline.slot } : {}),
        ...choices,
      });
      for (const variant of [0, 1, 2])
        bodies.push(
          make(
            action === "settle"
              ? settle(g, s, variant)
              : ultronBodyChoices(g, s, action, variant),
          ),
        );
      if (action === "attack") {
        const choice = ultronBodyChoices(g, s, action);
        if (choice.attack)
          bodies.push(make({ attack: scoringAttack(g, s, choice.attack) }));
      }
      if (action === "settle" && hasTech(g, g.turn, "soylent-green"))
        bodies.push(make(settle(g, s, 4)));
      const valid = rank(
        bodies
          .map((command) => ({ command, value: immediate(command) }))
          .filter((o) => Number.isFinite(o.value)),
        (o) => o.value,
      );
      groups.push({
        action,
        system: s.id,
        bodies: valid.map((o) => o.command),
        invest: make({ invest: true }),
        value: valid[0]?.value ?? -Infinity,
      });
    }
  const chosen = actions.flatMap((action) =>
    rank(
      groups.filter((row) => row.action === action),
      (row) => row.value,
    ).slice(0, 1),
  );
  const original = groups.find(
    (row) => row.system === baseline.system && row.action === baseline.action,
  );
  if (original && !chosen.includes(original)) chosen.push(original);
  const values: Command[] = [baseline];
  for (const row of chosen) values.push(...row.bodies.slice(0, 2), row.invest);
  const seen = new Set<string>();
  return values
    .filter((c) => {
      const key = JSON.stringify(c);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 9);
}
/** Public final-Tech alternatives. The caller supplies the frozen Base Ultron
 * purchase restrictions; other players' legal cards remain unrestricted.
 */
export function finalPurchaseCandidates(
  input: Game,
  baseline: Command,
  allowed: (id: string) => boolean,
): Command[] {
  const g = computerObservation(input, input.turn);
  if (!eligible(g, baseline) || g.phase !== "tech" || baseline.type !== "buy")
    return [];
  const cards = g.market.filter(
    (id) => id !== "tech.sabotage" && allowed(id) && !purchaseReason(g, id),
  );
  const critical = new Set([
    "tech.eminent-domain",
    "tech.genesis",
    "tech.planet-nine",
    "tech.planet-killer",
    "tech.arcologies",
    "tech.soylent-green",
    "tech.patents",
    "tech.frontier-pioneer",
  ]);
  const ordered = rank(
    cards,
    (id) => hardTechValue(g, id, 4) - purchaseCost(g, id) * 0.08,
  );
  const options: Command[] = [
    baseline,
    { type: "buy", tech: null },
    ...ordered
      .filter((id) => critical.has(id))
      .map((tech) => ({ type: "buy" as const, tech })),
  ];
  if (g.market.includes("tech.sabotage")) {
    const targets = sabotageTargets(g)
      .map((target) => ({ target, value: Number(CARD_MAP[target.tech].cost) }))
      .filter(
        (o) =>
          !purchaseReason(g, "tech.sabotage", g.turn, false, o.value, o.target),
      );
    for (const o of rank(
      targets,
      (o) =>
        Number(o.target.tech === "tech.eminent-domain") * 8 +
        g.players[o.target.player].techs.length -
        o.value * 0.1,
    ).slice(0, 3))
      options.push({
        type: "buy",
        tech: "tech.sabotage",
        target: o.target,
        value: o.value,
      });
  }
  options.push(...ordered.map((tech) => ({ type: "buy" as const, tech })));
  const seen = new Set<string>();
  return options
    .filter((c) => {
      const key = JSON.stringify(c);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 12);
}
/** Retain the published move unless completed public continuations improve a
 * win/tie outcome and none of three opponent-style hypotheses gets worse.
 */
function chooseFinalDecision(
  input: Game,
  baseline: Command,
  base: Policy,
  allowed: (id: string) => boolean,
): Command | null {
  if (!eligible(input, baseline)) return null;
  const g = computerObservation(input, input.turn),
    own = g.turn;
  const models: EndingModel[] = ["mixed", "hal", "skynet"];
  const share = (e: PublicEnding) =>
    e.winners.includes(own) ? 1 / e.winners.length : 0;
  const original = models.map((m) =>
    simulatePublicEnding(g, baseline, base, m),
  );
  if (original.some((e) => !e)) return null;
  const floor = original.map((e) => share(e!));
  if (floor.every((v) => v === 1)) return null;
  let best: Command | null = null,
    bestValue = floor.reduce((a, b) => a + b, 0);
  const candidates =
    g.phase === "tech"
      ? finalPurchaseCandidates(g, baseline, allowed)
      : finalActionCandidates(g, baseline);
  for (const command of candidates.slice(1)) {
    const ends = models.map((m) => simulatePublicEnding(g, command, base, m));
    if (ends.some((e) => !e)) continue;
    const wins = ends.map((e) => share(e!));
    if (wins.some((v, i) => v < floor[i])) continue;
    // Accept only outright predicted wins in every model. Later own guarded
    // improvements preserve that win; unmodelled future Ultron turns abort.
    if (!wins.every((v) => v === 1)) continue;
    const value = wins.reduce((a, b) => a + b, 0);
    if (value > bestValue) {
      bestValue = value;
      best = command;
    }
  }
  return best;
}
/** An optional search failure must never interrupt the existing valid move. */
export function guardedFinalDecision(
  input: Game,
  baseline: Command,
  base: Policy,
  allowed: (id: string) => boolean,
): Command | null {
  try {
    return chooseFinalDecision(input, baseline, base, allowed);
  } catch {
    return null;
  }
}
