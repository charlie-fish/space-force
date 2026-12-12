// Frozen v2.4.0 Skynet strategy 5; test/benchmark baseline only.
import { attackCost, attackTargetAllowed, blackHoles, canMove, canPlan, eventIs, forcedInvestment, hasTech, patrolBlocks, production, settlementSpace, } from "../../work/compiled/engine.js";
/** Fixed, bounded policy weights; experimental alternatives live only in work/. */
export const OPPONENT_WEIGHTS = {
    growth: 0.3,
    defense: 0.6,
    block: 1.3,
    tempo: 0.6,
};
const total = (values) => values.reduce((a, b) => a + b, 0);
const hasSlot = (g, id, action) => !g.players[id].used.includes(action) &&
    !forcedInvestment({ ...g, turn: id }, action);
function points(g) {
    const result = g.players.map((p) => p.techs.length);
    for (const s of g.systems) {
        for (const p of g.players)
            if (s.ships[p.id])
                result[p.id]++;
        for (const planet of s.planets)
            for (const p of g.players)
                if (planet.owners[p.id])
                    result[p.id] += planet.id.startsWith("forecast:") ? 0.75 : 1;
    }
    return result;
}
/** A plausible attack against scoring presence, not an opponent's actual choice. */
function exposedPoints(g, s, attacker, target, incoming) {
    if (!s.ships[target] && !s.planets.some((p) => p.owners[target]))
        return 0;
    if (!hasSlot(g, attacker, "attack"))
        return 0;
    const view = { ...g, turn: attacker };
    const ships = s.ships[attacker] +
        Number(hasTech(g, attacker, "cloaking") && g.players[attacker].reserve > 0);
    if (!ships && !incoming)
        return 0;
    const canShips = attackTargetAllowed(g, attacker, target, "ships");
    const canPlanets = attackTargetAllowed(g, attacker, target, "settlements");
    const colonies = s.planets
        .filter((p) => canPlanets && !p.owners[attacker] && p.owners[target] > 0)
        .map((p) => p.owners[target])
        .sort((a, b) => a - b);
    const damage = (budget) => {
        let best = 0;
        if (!budget)
            return best;
        for (const removeShips of [false, true]) {
            if (removeShips && (!canShips || !s.ships[target]))
                continue;
            const casualties = removeShips ? s.ships[target] : 0;
            if (attackCost(view, casualties, 0) > budget)
                continue;
            let loss = Number(removeShips), settlements = 0;
            const protectedPlanets = patrolBlocks(g, s, target, casualties);
            if (!protectedPlanets)
                for (const count of colonies) {
                    if (attackCost(view, casualties, settlements + count) > budget)
                        break;
                    settlements += count;
                    loss++;
                }
            const cost = attackCost(view, casualties, settlements);
            best = Math.max(best, loss - Number(cost === budget) * 0.5 - cost * 0.08);
        }
        return best;
    };
    const current = damage(ships);
    return (current +
        (incoming ? Math.max(0, damage(ships + incoming) - current) * 0.4 : 0));
}
/** Inputs must already have crossed computerObservation. No deck/history/secret-choice reads. */
export function createOpponentModel(root) {
    const own = root.turn;
    const cyberAttack = eventIs(root, "cyber-attack");
    const rivals = root.players
        .filter((p) => p.id !== own && !p.forfeited)
        .map((p) => p.id);
    const topology = root.players.map((p) => root.systems.map((to) => root.systems.flatMap((from, index) => canMove(root, p.id, from, to) ? [index] : [])));
    const cache = new WeakMap();
    const controlCache = new WeakMap();
    const assess = (g) => {
        const previous = cache.get(g);
        if (previous)
            return previous;
        const score = points(g);
        const leader = Math.max(0, ...rivals.map((id) => score[id]));
        const future = score.slice();
        const dangers = [];
        const intentions = [];
        for (const id of rivals) {
            const p = g.players[id], view = { ...g, turn: id };
            const free = g.phase === "plan" ? p.unplaced : 0;
            const slots = g.systems.map((s) => cyberAttack
                ? s.tokens.length
                : s.tokens.filter((owner) => owner === id).length);
            const count = total(slots) + free;
            if (!count)
                continue;
            const leadingTarget = g.players
                .filter((p) => p.id !== id && !p.forfeited)
                .sort((a, b) => score[b.id] - score[a.id])[0]?.id;
            const candidates = [];
            let danger = 0;
            for (const [index, s] of g.systems.entries()) {
                const placed = slots[index];
                const allowed = placed || (free && canPlan(view, s));
                if (!allowed)
                    continue;
                const top = s.tokens.at(-1);
                const access = placed ? (cyberAttack || top === id ? 1 : 0.65) : 0.45;
                const confidence = access * 0.65;
                const open = s.revealed
                    ? s.planets.filter((planet) => !planet.blocked &&
                        !planet.owners[id] &&
                        settlementSpace(view, planet) > 0 &&
                        !(planet.exploreFaceUp &&
                            planet.explore === "otherSettlement" &&
                            settlementSpace(view, planet) <= 1)).length
                    : 1.8;
                const incoming = hasSlot(g, id, "move")
                    ? Math.max(0, topology[id][index].reduce((n, from) => n + Math.max(0, g.systems[from].ships[id] - 1), 0) - blackHoles(s))
                    : 0;
                const add = (action, value, gain) => {
                    if (value > 0 && hasSlot(g, id, action))
                        candidates.push({
                            player: id,
                            system: s.id,
                            action,
                            value: value * access,
                            confidence,
                            incoming: action === "move" ? incoming : 0,
                            points: gain,
                        });
                };
                const pioneers = Number(hasTech(g, id, "frontier-pioneer") && p.reserve > 0);
                const freeMove = hasTech(g, id, "government-incentives") ? incoming : 0;
                const settlers = Math.min(open, s.ships[id] + pioneers + freeMove);
                add("settle", settlers * 4 + settlers * Math.min(3, g.roundLimit - g.round) * 0.3, settlers);
                const patrol = Number(s.ships[id] === 0 && incoming > 0);
                const rapid = Number(incoming > 0 && open > 0 && hasTech(g, id, "rapid-advance"));
                const expansion = hasSlot(g, id, "settle")
                    ? Math.min(open, Math.max(0, incoming - 1)) * 0.45
                    : 0;
                add("move", (patrol + rapid + expansion) * 4, patrol + rapid);
                const output = Math.min(p.reserve, production(view, s));
                if (output) {
                    const converts = hasTech(g, id, "population-explosion") || hasSlot(g, id, "settle");
                    const development = converts ? Math.min(open, output) : 0;
                    const useful = g.round < g.roundLimit || hasSlot(g, id, "move") || converts;
                    add("produce", output * (useful ? 0.5 : 0.2) + development * 2, development * 0.5);
                }
                const militaryIncoming = count >= 2 ? incoming : 0;
                const dangerHere = exposedPoints(g, s, id, own, militaryIncoming);
                danger = Math.max(danger, dangerHere * confidence);
                const attack = Math.max(dangerHere, leadingTarget !== undefined && leadingTarget !== own
                    ? exposedPoints(g, s, id, leadingTarget, militaryIncoming)
                    : 0);
                add("attack", attack * 4, 0);
            }
            candidates.sort((a, b) => b.value - a.value);
            const used = new Set(), remaining = slots.slice();
            let placements = free;
            const selected = [];
            for (const intent of candidates) {
                if (used.has(intent.action) || selected.length >= count)
                    continue;
                const index = g.systems.findIndex((s) => s.id === intent.system);
                if (remaining[index])
                    remaining[index]--;
                else if (placements)
                    placements--;
                else
                    continue;
                selected.push(intent);
                used.add(intent.action);
            }
            intentions.push(...selected);
            const growth = selected
                .filter((i) => i.action === "settle" || i.action === "produce")
                .reduce((best, i) => Math.max(best, i.points * i.confidence), 0);
            future[id] +=
                growth +
                    selected
                        .filter((i) => i.action === "move")
                        .reduce((n, i) => n + i.points * i.confidence, 0);
            dangers.push(danger);
        }
        dangers.sort((a, b) => b - a);
        const result = {
            intentions,
            growth: Math.max(0, Math.max(leader, ...rivals.map((id) => future[id])) - leader),
            danger: (dangers[0] ?? 0) + (dangers[1] ?? 0) * 0.25,
        };
        cache.set(g, result);
        return result;
    };
    const predicted = assess(root).intentions;
    // Cheap stack control is evaluated for every candidate. Full public-board
    // responses rerank only the fourteen retained candidates at each depth.
    const control = (g) => {
        if (cyberAttack)
            return 0;
        const cached = controlCache.get(g);
        if (cached !== undefined)
            return cached;
        const blocked = root.players.map(() => 0);
        for (const intent of predicted) {
            const s = g.systems.find((s) => s.id === intent.system);
            const id = intent.player;
            if (s.tokens.at(-1) !== own || !s.tokens.includes(id))
                continue;
            if (intent.action === "produce" &&
                (!g.players[id].reserve || !production(g, s, id)))
                continue;
            const cover = g.phase === "plan"
                ? Math.pow(0.55, Math.min(2, g.players[id].unplaced))
                : 1;
            const reorder = g.phase === "plan" &&
                (hasTech(g, id, "filibuster") ||
                    (eventIs(g, "scrambler") && g.activeEvent?.owner !== own))
                ? 0.25
                : 1;
            blocked[id] = Math.max(blocked[id], Math.min(2, intent.value / 4) * cover * reorder);
        }
        for (const id of rivals)
            if (blocked[id] &&
                hasTech(g, id, "insurance") &&
                g.players[id].reserve > 0 &&
                !g.systems.some((s) => s.tokens.at(-1) === id))
                blocked[id] = blocked[id] * 0.25 - 0.8;
        const result = Math.max(-2, Math.min(3, total(blocked)));
        controlCache.set(g, result);
        return result;
    };
    return {
        consumeAnyToken: cyberAttack,
        predictions: (g = root) => (g === root ? predicted : assess(g).intentions).map((i) => ({ ...i })),
        quickValue: (g, planning) => planning ? control(g) * OPPONENT_WEIGHTS.block : 0,
        evaluate: (g) => {
            const a = assess(g);
            return (-a.growth * OPPONENT_WEIGHTS.growth -
                a.danger * OPPONENT_WEIGHTS.defense);
        },
        tempo: (g, planning) => planning ? 0 : control(g) * OPPONENT_WEIGHTS.tempo,
    };
}
