import { sparklyFlow } from "../../work/compiled/rocket-trace.js";
import { computerMove as baseMove, computerDecisionOwner, computerObservation, chooseComputerCommand, } from "../../work/compiled/computer.js";
import { CARD_MAP } from "../../work/compiled/content.js";
import { expanded, hasAnimal, ordinaryShips, sparklyAt } from "../../work/compiled/tribes.js";
import { dolphinOptions, legalHomeSystems, lionTechOptions, reinforcementSystems, } from "../../work/compiled/expansion-engine.js";
import { attackCost, settlementSpace, system, production, forcedInvestment, patrolBlocks, } from "../../work/compiled/engine.js";
export { computerActor, computerDecisionOwner, computerStrategy, isComputer, } from "../../work/compiled/computer.js";
/** Expansion decisions share the existing public-observation boundary. */
export function expansionComputerCommand(g) {
    const p = g.players[g.turn], pending = g.pending;
    if (pending?.kind === "sparkly") {
        if (pending.flow) {
            const placements = sparklyFlow(pending.flow, undefined, (z) => z.startsWith("settlements:")
                ? 5
                : z.startsWith("ships:")
                    ? 4
                    : z === "reserve"
                        ? 2
                        : 0);
            if (placements)
                return { type: "sparkly", placements };
        }
        let left = 5;
        const placements = {};
        const entries = Object.entries(pending.bounds).sort(([a], [b]) => {
            const value = (z) => z.startsWith("settlements:")
                ? 5
                : z.startsWith("ships:")
                    ? 4
                    : z === "reserve"
                        ? 2
                        : 0;
            return value(b) - value(a) || a.localeCompare(b);
        });
        for (const [z, v] of entries) {
            placements[z] = v.min;
            left -= v.min;
        }
        for (const [z, v] of entries) {
            const n = Math.min(left, v.max - placements[z]);
            placements[z] += n;
            left -= n;
        }
        return { type: "sparkly", placements };
    }
    if (pending?.kind === "animal") {
        const animal = pending.animal;
        if (pending.stage === "setup") {
            if (animal === "ants") {
                const options = g.systems.filter((s) => g.players.some((q) => q.id !== p.id && q.home === s.id));
                const s = options.sort((a, b) => a.planets.find((q) => q.home).owners[p.id] -
                    b.planets.find((q) => q.home).owners[p.id])[0];
                return {
                    type: "animal",
                    system: s.id,
                    planet: s.planets.find((q) => q.home).id,
                    amount: 1,
                };
            }
            if (animal === "dolphins")
                return { type: "animal", ...dolphinOptions(g)[0] };
            if (animal === "storks") {
                const destination = g.systems
                    .filter((s) => s.revealed)
                    .sort((a, b) => b.planets.filter((q) => !q.home).length -
                    a.planets.filter((q) => !q.home).length)[0];
                return { type: "animal", ships: { [destination.id]: 3 } };
            }
            if (animal === "lions") {
                const preference = [
                    "tech.spice",
                    "tech.death-sun",
                    "tech.rapid-advance",
                    "tech.genesis",
                ];
                const options = lionTechOptions(g);
                options.sort((a, b) => (preference.includes(b)
                    ? 20 - preference.indexOf(b)
                    : Number(CARD_MAP[b].cost) / 2) -
                    (preference.includes(a)
                        ? 20 - preference.indexOf(a)
                        : Number(CARD_MAP[a].cost) / 2));
                return { type: "animal", tech: options[0] };
            }
        }
        if (pending.stage === "event") {
            const negative = [
                "event.famine",
                "event.communist-decree",
                "event.turtling",
                "event.luddite-decree",
                "event.ammo-shortage",
                "event.black-cloud",
                "event.force-field",
                "event.ion-storm",
                "event.earth-first",
            ];
            return {
                type: "animal",
                mode: p.reserve > 0
                    ? negative.includes(g.activeEvent.id)
                        ? "ignore"
                        : "apply"
                    : "normal",
            };
        }
        if (pending.stage === "reward") {
            if (animal === "minks")
                return { type: "animal", amount: Math.min(3, p.reserve) };
            const s = system(g, pending.system);
            const planet = s.planets
                .filter((q) => settlementSpace(g, q, p.id) > 0)
                .sort((a, b) => Number(b.owners[p.id] === 0) - Number(a.owners[p.id] === 0))[0];
            return planet && p.reserve
                ? { type: "animal", planet: planet.id }
                : { type: "animal", skip: true };
        }
        if (pending.stage === "action")
            return { type: "animal", skip: true };
    }
    if (g.phase === "homes" && !pending)
        return { type: "home", system: legalHomeSystems(g)[0].id };
    if (g.simultaneous?.stage === "resolve" &&
        g.simultaneous.frames[p.id]?.choosePower) {
        const choice = g.simultaneous.choices[p.id], s = system(g, choice.system);
        return choice.action === "attack" &&
            !p.tribe.actions.includes("produce") &&
            !forcedInvestment(g, "produce") &&
            production(g, s) > 1
            ? { type: "simPower", action: "produce" }
            : { type: "simPower", skip: true };
    }
    const command = chooseComputerCommand(g);
    if (command.type === "allocate" &&
        g.phase === "reinforce" &&
        hasAnimal(g, p.id, "storks")) {
        const target = reinforcementSystems(g).sort((a, b) => b.planets.filter((q) => !q.blocked && !q.owners[p.id] && settlementSpace(g, q, p.id) > 0).length -
            a.planets.filter((q) => !q.blocked && !q.owners[p.id] && settlementSpace(g, q, p.id) > 0).length)[0];
        const amount = Object.values(command.ships).reduce((a, b) => a + b, 0);
        return { ...command, ships: { [target.id]: amount } };
    }
    if ((command.type === "resolve" || command.type === "act") &&
        command.attack) {
        const target = command.type === "resolve" ? command.system : g.context.system, s = system(g, target);
        const a = command.attack;
        for (const [id, n] of Object.entries(a.ships))
            a.ships[id] = Math.min(n, ordinaryShips(g, Number(id), s.id));
        for (const [pid, targets] of Object.entries(a.settlements))
            for (const [id, n] of Object.entries(targets))
                targets[id] = Math.min(n, (s.planets.find((q) => q.id === pid)?.owners[Number(id)] ?? 0) -
                    sparklyAt(g.players[Number(id)], `settlements:${pid}`));
        for (const targets of Object.values(a.settlements))
            for (const id of Object.keys(targets))
                if (patrolBlocks(g, s, Number(id), a.ships[id] ?? 0))
                    targets[id] = 0;
        const available = ordinaryShips(g, p.id, s.id);
        while (attackCost(g, Object.values(a.ships).reduce((x, y) => x + y, 0), Object.values(a.settlements)
            .flatMap((x) => Object.values(x))
            .reduce((x, y) => x + y, 0)) > available) {
            const entry = Object.entries(a.ships).find(([, n]) => n > 0);
            if (entry)
                a.ships[entry[0]]--;
            else {
                const entries = Object.values(a.settlements).find((x) => Object.values(x).some((n) => n > 0));
                if (!entries)
                    break;
                const id = Object.keys(entries).find((id) => entries[id] > 0);
                entries[id]--;
            }
        }
        a.sacrifice = Math.min(a.sacrifice, available);
    }
    // Spend a Chameleon slot when an otherwise empty action can become productive.
    if (command.type === "resolve" &&
        !g.simultaneous &&
        command.invest &&
        hasAnimal(g, p.id, "chameleons") &&
        p.reserve > 0) {
        const s = system(g, command.system), used = p.tribe.actions;
        if (!used.includes("produce") &&
            !forcedInvestment(g, "produce") &&
            production(g, s) > 1)
            return { ...command, invest: false, power: { action: "produce" } };
        if (!used.includes("settle") &&
            s.ships[p.id] > 0 &&
            s.planets.some((q) => settlementSpace(g, q, p.id) > 0))
            return { ...command, invest: false, power: { action: "settle" } };
    }
    // Newts can redirect an idle action into a productive face-up system.
    if (command.type === "resolve" &&
        command.invest &&
        hasAnimal(g, p.id, "newts") &&
        p.reserve > 0 &&
        p.tribe.tokens < 2 &&
        command.action === "produce" &&
        !forcedInvestment(g, "produce")) {
        const target = g.systems
            .filter((s) => s.revealed && s.id !== command.system)
            .sort((a, b) => production(g, b) - production(g, a))[0];
        if (target && production(g, target) > 1)
            return { ...command, invest: false, power: { system: target.id } };
    }
    // Famine/Migration protection is public, so preserve opted-out Elephant pieces.
    if (command.type === "eventChoice" &&
        command.settlements &&
        g.activeEvent?.id === "event.migration")
        for (const s of g.systems)
            for (const q of s.planets)
                for (const id of g.activeEvent.ignore ?? [])
                    if (command.settlements[q.id])
                        command.settlements[q.id][id] = q.owners[id];
    return command;
}
export function computerMove(game, owner = computerDecisionOwner(game)) {
    if (!expanded(game))
        return baseMove(game, owner);
    return owner === null
        ? null
        : {
            owner,
            command: expansionComputerCommand(computerObservation(game, owner)),
        };
}
