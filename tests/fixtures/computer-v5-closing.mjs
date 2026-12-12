// Frozen v2.4.0 Skynet strategy 5; test/benchmark baseline only.
import { blackHoles, canMove, hasTech, isFinalRound, purchaseCost, purchaseReason, settlementSpace, } from "../../work/compiled/engine.js";
import { positionValue } from "./computer-v5-search.mjs";
/** Investments, a Tech, then endgame powers. The final Economy has no free Reinforcements. */
export function closingValue(root) {
    if (!isFinalRound(root))
        return positionValue;
    const future = { ...root, activeEvent: null, phase: "tech" };
    const options = root.players.map((p) => {
        const rich = {
            ...future,
            turn: p.id,
            players: future.players.map((q) => q.id === p.id ? { ...q, credits: 100, reserve: 1 } : q),
        };
        const legal = root.market.filter((id) => id !== "tech.sabotage" && !purchaseReason(rich, id, p.id));
        const cheapest = legal
            .slice()
            .sort((a, b) => purchaseCost(rich, a, p.id) - purchaseCost(rich, b, p.id))[0];
        return [
            ...new Set([
                cheapest,
                ...legal.filter((id) => [
                    "tech.eminent-domain",
                    "tech.genesis",
                    "tech.planet-nine",
                    "tech.arcologies",
                    "tech.soylent-green",
                ].includes(id)),
            ]),
        ]
            .filter((id) => Boolean(id))
            .map((id) => ({ id, cost: purchaseCost(rich, id, p.id) }));
    });
    const caches = root.players.map(() => new Map());
    return (g) => {
        const view = { ...g, activeEvent: null };
        const estimates = g.players.map((p) => {
            // Other players' fleets and token order cannot change this player's
            // closing resources. Keep every input that can: geometry, capacity,
            // ownership, known Explore effects, Techs and the player's own fleet.
            const key = JSON.stringify([
                p.home,
                p.reserve,
                p.credits,
                p.invested,
                p.techs,
                g.features.planet,
                g.systems.map((s) => [
                    s.id,
                    s.template,
                    s.q,
                    s.r,
                    s.revealed,
                    s.rotation,
                    s.extraWarp,
                    s.extraHoles,
                    s.extraEdges,
                    s.ships[p.id],
                    s.planets.map((planet) => [
                        planet.id,
                        planet.capacity,
                        planet.blocked,
                        planet.owners[p.id],
                        planet.owners.reduce((a, b) => a + b, 0),
                        planet.exploreFaceUp ? planet.explore : null,
                    ]),
                ]),
            ]);
            const cache = caches[p.id], cached = cache.get(key);
            if (cached)
                return cached;
            let raw = p.techs.length, unsupported = 0;
            for (const s of g.systems) {
                if (s.ships[p.id])
                    raw++;
                else if (s.id === p.home ||
                    s.planets.some((planet) => planet.owners[p.id]))
                    unsupported++;
                for (const planet of s.planets)
                    if (planet.owners[p.id])
                        raw += planet.id.startsWith("forecast:") ? 0.75 : 1;
            }
            const home = g.systems.find((s) => s.id === p.home);
            const full = home?.planets
                .filter((p) => !p.blocked)
                .every((p) => p.owners.reduce((a, b) => a + b, 0) >= p.capacity);
            const incoming = home
                ? Math.max(0, g.systems
                    .filter((s) => canMove(view, p.id, s, home))
                    .reduce((n, s) => n + Math.max(0, s.ships[p.id] - 1), 0) -
                    blackHoles(home))
                : 0;
            const genesisTargets = options[p.id].some((c) => c.id === "tech.genesis")
                ? g.systems
                    .flatMap((s) => s.revealed ? s.planets.map((planet) => ({ s, planet })) : [])
                    .filter(({ planet }) => !planet.blocked &&
                    !planet.owners.some(Boolean) &&
                    !(planet.exploreFaceUp &&
                        planet.explore === "otherSettlement" &&
                        settlementSpace(view, planet, p.id) <= 1))
                : [];
            // Investments precede buying Techs, so this needs an already-owned power.
            const investConversions = home && hasTech(view, p.id, "eminent-domain")
                ? home.planets.filter((planet) => !planet.blocked &&
                    !planet.owners[p.id] &&
                    settlementSpace(view, planet, p.id) > 0).length
                : 0;
            let best = { points: raw, credits: p.credits };
            for (let credits = 0; credits <= p.invested; credits++) {
                const budget = p.credits + credits, ships = p.invested - credits;
                for (const card of [{ id: "", cost: 0 }, ...options[p.id]]) {
                    if (budget < card.cost || (card.id && p.reserve + card.cost < 1))
                        continue;
                    let reserve = p.reserve + card.cost - Number(Boolean(card.id));
                    let points = raw + Number(Boolean(card.id)), coins = budget - card.cost;
                    const has = (id) => card.id === `tech.${id}` || hasTech(view, p.id, id);
                    const genesis = card.id === "tech.genesis" && reserve > 0 ? genesisTargets : [];
                    if (genesis.length) {
                        points++;
                        reserve--;
                    }
                    const domain = has("eminent-domain") && home;
                    let open = domain
                        ? home.planets.filter((planet) => !planet.blocked &&
                            !planet.owners[p.id] &&
                            (planet.capacity + Number(has("arcologies")) >
                                planet.owners.reduce((a, b) => a + b, 0) ||
                                (full && has("soylent-green")))).length
                        : 0;
                    if (domain && card.id === "tech.planet-nine" && !g.features.planet)
                        open++;
                    if (domain &&
                        genesis.length &&
                        genesis.every(({ s }) => s.id === home.id))
                        open = Math.max(0, open - 1);
                    let homeShips = domain ? home.ships[p.id] : 0;
                    if (domain && has("frontier-pioneer") && reserve > 0) {
                        reserve--;
                        homeShips++;
                    }
                    if (domain && has("government-incentives")) {
                        homeShips += incoming;
                        if (has("mercenaries")) {
                            const extra = Math.min(3, coins, Math.max(0, open + 1 - homeShips));
                            coins -= extra;
                            homeShips += extra;
                        }
                    }
                    const converted = domain
                        ? Math.min(open, Math.max(0, homeShips - 1))
                        : 0;
                    const newHomePatrol = Number(Boolean(domain && !home.ships[p.id] && homeShips > 0));
                    points +=
                        converted +
                            newHomePatrol +
                            Math.min(ships, unsupported -
                                newHomePatrol +
                                Math.max(0, investConversions - converted));
                    if (points > best.points ||
                        (points === best.points && coins > best.credits))
                        best = { points, credits: coins };
                }
            }
            if (cache.size >= 128)
                cache.clear();
            cache.set(key, best);
            return best;
        });
        const own = g.turn, rivals = estimates.filter((_, id) => id !== own && !g.players[id].forfeited);
        const flexible = !g.players[own].used.includes("move") ||
            !g.players[own].used.includes("settle") ||
            (hasTech(g, own, "population-explosion") &&
                !g.players[own].used.includes("produce"));
        const fleet = flexible
            ? g.systems.reduce((n, s) => n + Math.min(4, Math.max(0, s.ships[own] - 1)) * 0.12, 0)
            : 0;
        return (estimates[own].points * 4 -
            Math.max(0, ...rivals.map((p) => p.points)) *
                (g.players.length === 2 ? 2.5 : 1.7) +
            estimates[own].credits * 0.035 +
            fleet);
    };
}
