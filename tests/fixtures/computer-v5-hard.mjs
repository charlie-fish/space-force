// Frozen v2.4.0 Skynet strategy 5; test/benchmark baseline only.
import { CARD_MAP } from "../../work/compiled/content.js";
import { attackCost, attackTargetAllowed, blackHoles, canMove, featureOptions, hasTech, isFinalRound, patrolBlocks, production, purchaseCost, scoreGame, settlementSpace, } from "../../work/compiled/engine.js";
import { earthFirstOverridesDisruptor } from "../../work/compiled/events.js";
import { historicalMigration, migrationPlan } from "../../work/compiled/migration.js";
const sum = (xs) => xs.reduce((a, b) => a + b, 0);
const total = (values = {}) => sum(Object.values(values));
/** All inputs have already passed the computer's hidden-information boundary. */
export function rivalWeights(g) {
    const scores = scoreGame(g), leader = Math.max(0, ...scores
        .filter((s) => s.player !== g.turn && !g.players[s.player].forfeited)
        .map((s) => s.total));
    return g.players.map((p) => p.id === g.turn
        ? 0
        : p.forfeited
            ? 0.03
            : g.players.length === 2
                ? 1
                : 0.15 + 0.85 * Math.exp((scores[p.id].total - leader) / 3));
}
/** Three starting Ships can settle small planets before a productive opening. */
export function openingHomeValue(g, s) {
    const planets = s.planets
        .filter((p) => !p.home && !p.blocked)
        .sort((a, b) => a.capacity - b.capacity);
    const openingIncome = 1 +
        Math.min(3, planets.length) +
        planets.slice(0, 3).filter((p) => p.capacity === 1).length;
    const routes = g.systems.filter((to) => to.role === "hidden" && canMove(g, g.turn, s, to)).length;
    return (openingIncome * 1.5 +
        planets.length * 0.6 +
        sum(planets.map((p) => p.capacity)) * 0.05 +
        Math.min(2, routes) * 0.5 -
        blackHoles(s) * 0.7);
}
/** Excess sacrifices are legal for humans too. Preserve a useful growing fleet. */
export function fundedAttack(g, s, base, creditGoal, variant) {
    if (!variant)
        return base;
    const keep = isFinalRound(g) ? 1 : 3;
    const surplus = Math.max(0, s.ships[g.turn] - keep - base.sacrifice);
    const extra = variant === 1
        ? Math.max(0, creditGoal - g.players[g.turn].credits - base.sacrifice)
        : variant === 2
            ? surplus
            : 1;
    return { ...base, sacrifice: base.sacrifice + Math.min(surplus, extra) };
}
export function hardFeatureValue(g, tech, option) {
    const own = g.turn, s = g.systems.find((s) => s.id === option.system), planet = s.planets.find((p) => p.id === option.planet), weights = rivalWeights(g);
    if (tech === "tech.planet-killer") {
        if (!planet)
            return 0;
        const scores = scoreGame(g).filter((score) => score.player !== own && !g.players[score.player].forfeited);
        const before = Math.max(0, ...scores.map((s) => s.total)), after = Math.max(0, ...scores.map((s) => s.total - Number(planet.owners[s.player] > 0)));
        return ((before - after) * (g.players.length === 2 ? 3.5 : 2) -
            Number(planet.owners[own] > 0) * 4 -
            sum(planet.owners.map((n, id) => (id === own ? 0 : n * weights[id]))) *
                0.03);
    }
    if (tech === "tech.disruptor") {
        if (g.round >= g.roundLimit || earthFirstOverridesDisruptor(g, own, s.id))
            return 0;
        return (sum(g.players
            .filter((p) => p.id !== own)
            .map((p) => weights[p.id] *
            (production(g, s, p.id) * 0.8 +
                Number(s.id === p.home) +
                Math.min(3, s.ships[p.id]) * 0.4))) +
            Number(s.planets.some((p) => p.owners[own])) * 0.5);
    }
    if (tech === "tech.planet-nine")
        return ((s.ships[own] ? 3 : 0) +
            Number(s.planets.some((p) => p.owners[own])) +
            Number(s.id === g.players[own].home && hasTech(g, own, "eminent-domain")) *
                4 -
            blackHoles(s) * 0.3);
    if (tech === "tech.genesis" && planet) {
        if (planet.exploreFaceUp &&
            planet.explore === "otherSettlement" &&
            settlementSpace(g, planet) <= 1)
            return -2;
        return (4 +
            Number(planet.capacity === 1) * 0.5 +
            Number(s.ships[own] > 0) * 0.4 +
            Number(!s.ships[own]) * 1.5 -
            blackHoles(s) * 0.15);
    }
    return null;
}
export function hardTechValue(g, id, fallback) {
    const p = g.players[g.turn], left = Math.max(0, g.roundLimit - g.round), key = id.slice(5);
    if (["planet-killer", "genesis", "planet-nine"].includes(key)) {
        const options = featureOptions(g, id);
        if (!options.length)
            return 4;
        const best = Math.max(...options.map((o) => hardFeatureValue(g, id, o) ?? 0));
        if (key === "planet-killer" || key === "genesis")
            return 4 + (key === "genesis" ? best : Math.max(0, best));
        if (key === "planet-nine")
            return (4 +
                (left || hasTech(g, g.turn, "eminent-domain") ? Math.min(4, best) : 0));
    }
    if (key === "research-lab" && left >= 3) {
        const available = g.market.filter((id) => id !== "tech.sabotage" &&
            !p.techs.includes(id) &&
            !g.players.some((other) => other.id !== p.id &&
                hasTech(g, other.id, "patents") &&
                other.techs.includes(id)));
        return 4 + Math.min(left, available.length) * 2.5 + Math.min(left, 2) * 1.2;
    }
    if (key === "eminent-domain" && p.home) {
        const s = g.systems.find((s) => s.id === p.home), open = s.planets.filter((planet) => !planet.owners[p.id] && settlementSpace(g, planet) > 0).length;
        let supply = s.ships[p.id];
        if (left)
            supply += Math.min(3, p.reserve + purchaseCost(g, id) - 1);
        else {
            const afterPayment = p.reserve + purchaseCost(g, id) - 1;
            if (hasTech(g, p.id, "frontier-pioneer") && afterPayment > 0)
                supply++;
            if (hasTech(g, p.id, "government-incentives")) {
                supply += Math.max(0, g.systems
                    .filter((from) => canMove(g, p.id, from, s))
                    .reduce((n, from) => n + Math.max(0, from.ships[p.id] - 1), 0) -
                    blackHoles(s));
                if (hasTech(g, p.id, "mercenaries"))
                    supply += Math.min(3, Math.max(0, p.credits - purchaseCost(g, id)), Math.max(0, open + 1 - supply));
            }
        }
        return (4 +
            (Math.min(open, Math.max(0, supply - 1)) +
                Number(!left && !s.ships[p.id] && supply > 0)) *
                (left ? 2.5 : 4));
    }
    return fallback;
}
/** Removing a spent immediate effect removes its score, not its board token. */
export function sabotageValue(g, target, ongoingValue) {
    const immediate = [
        "genesis",
        "planet-nine",
        "planet-killer",
        "artificial-warp",
        "kessler-syndrome",
        "disruptor",
    ].some((key) => target.tech === `tech.${key}`);
    const weight = rivalWeights(g)[target.player], cost = Number(CARD_MAP[target.tech].cost);
    const rivals = scoreGame(g).filter((score) => score.player !== g.turn && !g.players[score.player].forfeited);
    const drop = Math.max(0, ...rivals.map((s) => s.total)) -
        Math.max(0, ...rivals.map((s) => s.total - Number(s.player === target.player)));
    return (4 +
        drop * (g.players.length === 2 ? 3.5 : 1.8) +
        weight *
            (immediate
                ? 0
                : (Math.max(0, ongoingValue - 4) * 0.8) /
                    Math.max(1, g.players.length - 1)) -
        cost * 0.32);
}
/** A bounded search of complete scoring targets supplements incremental combat. */
export function scoringAttack(g, s, baseline) {
    const own = g.turn, budget = s.ships[own];
    if (!budget)
        return baseline;
    const weights = rivalWeights(g);
    const value = (a) => {
        let v = -(a.sacrifice === budget ? 4 : 0) - a.sacrifice * 0.1;
        for (const p of g.players)
            if (p.id !== own) {
                const ships = a.ships[p.id] ?? 0;
                v +=
                    weights[p.id] *
                        (ships * 0.1 + Number(ships > 0 && ships === s.ships[p.id]) * 4);
                for (const planet of s.planets) {
                    const n = a.settlements[planet.id]?.[p.id] ?? 0;
                    v +=
                        weights[p.id] *
                            (n * 0.2 + Number(n > 0 && n === planet.owners[p.id]) * 4);
                }
            }
        return v;
    };
    let best = baseline, bestValue = value(baseline);
    let beam = [{ sacrifice: 0, ships: {}, settlements: {} }];
    const groups = g.players.flatMap((p) => p.id === own
        ? []
        : [
            ...(s.ships[p.id] && attackTargetAllowed(g, own, p.id, "ships")
                ? [{ owner: p.id, planet: "", n: s.ships[p.id] }]
                : []),
            ...s.planets
                .filter((planet) => !planet.owners[own] &&
                planet.owners[p.id] &&
                attackTargetAllowed(g, own, p.id, "settlements"))
                .map((planet) => ({
                owner: p.id,
                planet: planet.id,
                n: planet.owners[p.id],
            })),
        ]);
    // At most six complete removals, eight retained alternatives, and no random rollouts.
    for (let depth = 0; depth < Math.min(6, groups.length); depth++) {
        const seen = new Set(), candidates = [];
        for (const a of beam)
            for (const group of groups) {
                if (group.planet
                    ? a.settlements[group.planet]?.[group.owner]
                    : a.ships[group.owner])
                    continue;
                if (group.planet &&
                    patrolBlocks(g, s, group.owner, a.ships[group.owner] ?? 0))
                    continue;
                const next = {
                    sacrifice: 0,
                    ships: { ...a.ships },
                    settlements: Object.fromEntries(Object.entries(a.settlements).map(([id, n]) => [id, { ...n }])),
                };
                if (group.planet)
                    (next.settlements[group.planet] ??= {})[group.owner] = group.n;
                else
                    next.ships[group.owner] = group.n;
                next.sacrifice = attackCost(g, total(next.ships), sum(Object.values(next.settlements).map(total)));
                if (next.sacrifice > budget)
                    continue;
                const signature = groups
                    .map((group) => group.planet
                    ? (next.settlements[group.planet]?.[group.owner] ?? 0)
                    : (next.ships[group.owner] ?? 0))
                    .join(",");
                if (seen.has(signature))
                    continue;
                seen.add(signature);
                const v = value(next);
                if (v > bestValue) {
                    best = next;
                    bestValue = v;
                }
                candidates.push({ payload: next, value: v });
            }
        candidates.sort((a, b) => b.value - a.value);
        beam = candidates.slice(0, 8).map((c) => c.payload);
        if (!beam.length)
            break;
    }
    return best;
}
/** Reallocate only public settlements; totals, capacity and Arcologies stay authoritative. */
export function hardMigration(g) {
    const own = g.turn, weights = rivalWeights(g), tiles = g.systems.filter((s) => s.revealed), legacy = historicalMigration(g);
    const rivals = g.players
        .filter((p) => p.id !== own)
        .sort((a, b) => weights[b.id] - weights[a.id])
        .map((p) => p.id);
    let best = null;
    const value = (systems) => {
        let score = 0;
        for (const s of systems)
            for (const planet of s.planets)
                for (const p of g.players)
                    if (planet.owners[p.id])
                        score += p.id === own ? 4 : -weights[p.id] * 2.5;
        return (score +
            sum(systems.map((s) => production(g, s, own))) *
                Math.min(3, Math.max(0, g.roundLimit - g.round)) *
                0.15);
    };
    for (let a = 0; a < tiles.length; a++)
        for (let b = legacy ? a : a + 1; b < (legacy ? a + 1 : tiles.length); b++) {
            const targets = legacy ? [tiles[a]] : [tiles[a], tiles[b]], planets = targets.flatMap((s) => s.planets), before = value(targets);
            const amounts = g.players.map((p) => sum(planets.map((planet) => planet.owners[p.id])));
            const usable = planets.filter((p) => !p.blocked);
            // An already over-capacity Arcologies layout can always use the original fallback.
            if (sum(amounts) > sum(usable.map((p) => p.capacity)))
                continue;
            for (const ownFirst of [true, false]) {
                const placements = Object.fromEntries(planets.map((p) => [p.id, g.players.map(() => 0)]));
                const left = amounts.slice();
                const space = (id) => {
                    const p = planets.find((p) => p.id === id);
                    return (p.blocked ? 0 : p.capacity) - sum(placements[id]);
                };
                const spread = () => {
                    for (const p of usable
                        .slice()
                        .sort((a, b) => a.capacity - b.capacity))
                        if (left[own] && space(p.id) > 0) {
                            placements[p.id][own]++;
                            left[own]--;
                        }
                };
                const pack = (id) => {
                    for (const p of usable
                        .slice()
                        .sort((a, b) => Number(placements[b.id][id] > 0) -
                        Number(placements[a.id][id] > 0) || space(b.id) - space(a.id))) {
                        const n = Math.min(left[id], space(p.id));
                        if (n > 0) {
                            placements[p.id][id] += n;
                            left[id] -= n;
                        }
                    }
                };
                if (ownFirst)
                    spread();
                for (const rival of rivals)
                    pack(rival);
                if (!ownFirst)
                    spread();
                pack(own);
                if (left.some((n) => n))
                    continue;
                const ids = targets.map((s) => s.id);
                try {
                    migrationPlan(g, ids, placements);
                }
                catch {
                    continue;
                }
                const after = targets.map((s) => ({
                    ...s,
                    planets: s.planets.map((p) => ({ ...p, owners: placements[p.id] })),
                }));
                const gain = value(after) - before;
                if (gain > 0 && gain > (best?.gain ?? 0))
                    best = { systems: ids, settlements: placements, gain };
            }
        }
    return best;
}
