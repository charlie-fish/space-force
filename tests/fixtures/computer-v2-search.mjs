// Frozen v2.1.1 strategy 2 from 7d093be2e97f12666587ac34e82e978fd545561f; benchmark only.
import { ACTION_ORDER } from "../../work/compiled/simultaneous.js";
import { blackHoles, canMove, canPlan, forcedInvestment, hasTech, investmentAmount, production, purchaseReason, settlementSpace, } from "../../work/compiled/engine.js";
const total = (values = {}) => Object.values(values).reduce((a, b) => a + b, 0);
const sum = (values) => values.reduce((a, b) => a + b, 0);
const remaining = (g) => Math.max(0, g.roundLimit - g.round);
/** Value only observable resources and control, with a shorter horizon near scoring. */
export function positionValue(g, topology) {
    const own = g.turn, p = g.players[own], horizon = Math.min(3, remaining(g));
    const points = g.players.map((player) => player.techs.length);
    let fleet = 0, income = 0, unsupported = 0;
    for (const [index, s] of g.systems.entries()) {
        for (const planet of s.planets)
            for (const other of g.players)
                if (planet.owners[other.id])
                    points[other.id] += planet.id.startsWith("forecast:") ? 0.75 : 1;
        for (const other of g.players)
            if (s.ships[other.id])
                points[other.id]++;
        income += production(g, s, own);
        if (!s.ships[own] &&
            (s.id === p.home || s.planets.some((planet) => planet.owners[own])))
            unsupported++;
        if (s.ships[own]) {
            const space = s.planets.filter((planet) => !planet.blocked &&
                !planet.owners[own] &&
                settlementSpace(g, planet) > 0).length;
            const routes = s.revealed
                ? Math.max(0, ...(topology
                    ? topology[index].map((i) => g.systems[i])
                    : g.systems.filter((to) => canMove(g, own, s, to))).map((to) => to.revealed
                    ? to.planets.filter((planet) => !planet.blocked &&
                        !planet.owners[own] &&
                        settlementSpace(g, planet) > 0).length
                    : 1.8))
                : 1.5;
            const useful = Math.min(Math.max(0, s.ships[own] - 1), space + routes + 1);
            fleet +=
                useful * (0.15 + horizon * 0.065) + Math.log1p(s.ships[own]) * 0.025;
            const enemy = Math.max(0, ...s.ships.filter((_, id) => id !== own));
            if (enemy >= s.ships[own] * 2 &&
                s.planets.some((planet) => planet.owners[own]))
                fleet -= 0.4;
        }
    }
    const rivals = points.filter((_, id) => id !== own && !g.players[id].forfeited);
    const leader = Math.max(0, ...rivals);
    const credit = p.credits * (horizon ? 0.2 : 0.035) +
        (horizon ? Math.min(p.credits, 6) * 0.06 : 0);
    const refill = Math.min(unsupported, 3 + p.invested, p.reserve + p.invested) * 2.7;
    const buying = !horizon && p.credits + p.invested > 0
        ? {
            ...g,
            players: g.players.map((other) => other.id === own
                ? { ...other, credits: other.credits + p.invested }
                : other),
        }
        : null;
    const purchase = buying &&
        g.market.some((id) => id !== "tech.sabotage" && !purchaseReason(buying, id))
        ? 3.6
        : 0;
    return (points[own] * 4 -
        leader * (g.players.length === 2 ? 2.5 : 1.7) +
        fleet +
        credit +
        Math.min(p.reserve, income) * horizon * 0.08 +
        income * horizon * 0.16 +
        p.invested * (horizon ? 0.65 : 0.035) +
        purchase +
        refill -
        (p.reserve === 0 && income > 0 && horizon ? 0.4 : 0));
}
function copyPosition(g) {
    return {
        ...g,
        players: g.players.map((p) => ({ ...p })),
        systems: g.systems.map((s) => ({
            ...s,
            ships: s.ships.slice(),
            planets: s.planets.map((p) => ({ ...p, owners: p.owners.slice() })),
        })),
    };
}
/** A small belief forecast, never an authoritative game or a hidden-card rollout. */
export function forecastAction(g, action, tools) {
    const next = copyPosition(g), own = next.turn, p = next.players[own];
    const s = next.systems.find((s) => s.id === action.system);
    const invest = () => {
        const n = Math.min(p.reserve, investmentAmount(next));
        p.reserve -= n;
        p.invested += n;
    };
    const addShip = () => {
        if (p.reserve) {
            p.reserve--;
            s.ships[own]++;
        }
    };
    const convert = () => {
        const planet = s.planets
            .filter((planet) => settlementSpace(next, planet) > 0)
            .sort((a, b) => Number(Boolean(a.owners[own])) - Number(Boolean(b.owners[own])) ||
            a.capacity - b.capacity)[0];
        if (planet && s.ships[own]) {
            s.ships[own]--;
            planet.owners[own]++;
        }
    };
    const run = (kind, source = "", depth = 0) => {
        if (depth > 4)
            return;
        if (forcedInvestment(next, kind)) {
            invest();
            return;
        }
        if (kind === "settle") {
            if (hasTech(next, own, "frontier-pioneer"))
                addShip();
            if (hasTech(next, own, "government-incentives"))
                run("move", "government-incentives", depth + 1);
        }
        if (kind === "attack" && hasTech(next, own, "cloaking"))
            addShip();
        const choices = tools.choices(next, s, kind);
        if (kind === "move") {
            const incoming = total(choices.sources);
            for (const [id, n] of Object.entries(choices.sources ?? {}))
                next.systems.find((s) => s.id === id).ships[own] -= n;
            const lost = Math.min(incoming, blackHoles(s));
            s.ships[own] += incoming - lost;
            p.credits += lost;
            if (!s.revealed && incoming && !s.planets.length) {
                // Unknown tiles use a fixed conservative expectation, independent of their real face.
                s.planets = [0, 1].map((n) => ({
                    id: `forecast:${s.id}:${n}`,
                    capacity: 2,
                    home: false,
                    owners: next.players.map(() => 0),
                    x: 0,
                    y: 0,
                    explore: null,
                    blocked: false,
                }));
            }
            if (hasTech(next, own, "mercenaries")) {
                const wanted = s.planets.filter((planet) => !planet.owners[own] && settlementSpace(next, planet)).length + 1;
                const n = Math.min(3, p.credits, Math.max(0, wanted - s.ships[own]));
                p.credits -= n;
                s.ships[own] += n;
            }
            if (hasTech(next, own, "rapid-advance"))
                convert();
        }
        else if (kind === "settle") {
            for (const [id, n] of Object.entries(choices.settlements ?? {})) {
                const planet = s.planets.find((planet) => planet.id === id);
                const count = Math.min(n, s.ships[own], settlementSpace(next, planet));
                s.ships[own] -= count;
                planet.owners[own] += count;
            }
            for (const [id, targets] of Object.entries(choices.replacements ?? {})) {
                const planet = s.planets.find((planet) => planet.id === id);
                for (const [other, n] of Object.entries(targets)) {
                    planet.owners[Number(other)] -= n;
                    next.players[Number(other)].credits += n;
                    planet.owners[own] += n;
                    s.ships[own] -= n;
                }
            }
        }
        else if (kind === "produce") {
            const output = Math.min(p.reserve, production(next, s)), credits = Math.min(output, choices.credits ?? 0);
            p.reserve -= output;
            p.credits += credits;
            s.ships[own] += output - credits;
        }
        else {
            const attack = choices.attack;
            if (attack) {
                s.ships[own] -= attack.sacrifice;
                p.credits += attack.sacrifice;
                for (const [other, n] of Object.entries(attack.ships)) {
                    s.ships[Number(other)] -= n;
                    next.players[Number(other)].credits += n;
                }
                for (const [id, targets] of Object.entries(attack.settlements))
                    for (const [other, n] of Object.entries(targets)) {
                        s.planets.find((planet) => planet.id === id).owners[Number(other)] -= n;
                        next.players[Number(other)].credits += n;
                    }
            }
        }
        if ((next.phase === "actions" || next.phase === "plan") &&
            hasTech(next, own, "banking"))
            invest();
        if (kind === "produce") {
            if (hasTech(next, own, "population-explosion"))
                run("settle", "population-explosion", depth + 1);
            if (source !== "spice" && hasTech(next, own, "spice"))
                run("produce", "spice", depth + 1);
        }
    };
    if (action.invest)
        invest();
    else
        run(action.action);
    return next;
}
/** Beam search assigns the remaining once-per-round slots together with their systems. */
export function searchRound(g, tools, planning, legalFirst) {
    const actions = ACTION_ORDER.filter((action) => !g.players[g.turn].used.includes(action));
    if (!actions.length)
        return null;
    const counts = g.systems.map((s) => s.tokens.filter((id) => id === g.turn).length);
    // Forecasts change resources/ownership, never this observation's movement topology.
    const topology = g.systems.map((from) => g.systems.flatMap((to, index) => canMove(g, g.turn, from, to) ? [index] : []));
    const depth = planning
        ? Math.min(actions.length, sum(counts) + g.players[g.turn].unplaced)
        : Math.min(actions.length, Math.max(1, sum(counts)));
    let beam = [
        {
            game: g,
            actions,
            counts,
            free: planning ? g.players[g.turn].unplaced : 0,
            placements: [],
            first: null,
            value: positionValue(g, topology),
        },
    ];
    for (let step = 0; step < depth; step++) {
        const candidates = [];
        const retain = (candidate) => {
            const index = candidates.findIndex((other) => candidate.value > other.value);
            if (index < 0) {
                if (candidates.length < 5)
                    candidates.push(candidate);
            }
            else {
                candidates.splice(index, 0, candidate);
                if (candidates.length > 5)
                    candidates.pop();
            }
        };
        for (const node of beam) {
            for (let i = 0; i < g.systems.length; i++) {
                const s = node.game.systems[i];
                const placed = node.counts[i] > 0;
                if (!planning && step === 0 && !legalFirst?.includes(s.id))
                    continue;
                if (!placed &&
                    !(node.free && canPlan(node.game, s)) &&
                    !(step === 0 && legalFirst?.includes(s.id)))
                    continue;
                for (const action of node.actions)
                    for (const invest of [false, true]) {
                        if (!invest && forcedInvestment(node.game, action))
                            continue;
                        const choice = { system: s.id, action, invest };
                        const next = forecastAction(node.game, choice, tools);
                        if (!placed && planning)
                            next.systems[i].tokens = [...next.systems[i].tokens, g.turn];
                        const nextCounts = node.counts.slice();
                        if (placed)
                            nextCounts[i]--;
                        retain({
                            game: next,
                            actions: node.actions.filter((a) => a !== action),
                            counts: nextCounts,
                            free: node.free - Number(!placed && planning),
                            placements: !placed && planning
                                ? [...node.placements, s.id]
                                : node.placements,
                            first: node.first ?? choice,
                            value: positionValue(next, topology) -
                                (planning && !placed ? s.tokens.length * 0.012 : 0),
                        });
                    }
            }
        }
        beam = candidates;
        if (!beam.length)
            return null;
    }
    const best = beam.find((node) => !planning || node.placements.length > 0);
    return best?.first
        ? { first: best.first, placement: best.placements[0], value: best.value }
        : null;
}
