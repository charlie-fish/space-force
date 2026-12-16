import { ultronCommand, ULTRON_VERSION, PREVIOUS_ULTRON_VERSION } from "./computer-ultron.js";
import { ultronBaseCommand, ULTRON_BASE_VERSION } from "./computer-ultron-base.js";
import { elephantEventModes, multiculturalTargets, revisedEventChoices, extendedElephantEvents } from "./events.js";
import { sparklyFlow } from "./rocket-trace.js";
import {
  computerMove as baseMove,
  computerDecisionOwner,
  computerObservation,
  chooseComputerCommand,
  computerActor,
  computerStrategy as baseStrategy,
} from "./computer.js";
import { CARD_MAP } from "./content.js";
import { expanded, hasAnimal, ordinaryShips, sparklyAt } from "./tribes.js";
import {
  dolphinOptions,
  legalHomeSystems,
  lionTechOptions,
  reinforcementSystems,
  storkSetupSystems,
} from "./expansion-engine.js";
import {
  attackCost,
  settlementSpace,
  system,
  production,
  forcedInvestment,
  patrolBlocks,
} from "./engine.js";
import type { Command, Game } from "./types.js";
export {
  computerActor,
  computerDecisionOwner,
  isComputer,
} from "./computer.js";

/** Expansion decisions share the existing public-observation boundary. */
export function expansionComputerCommand(g: Game): Command {
  const command = currentEventCommand(g, chooseExpansionCommand(g));
  // The engine validates the performed action before applying Event restrictions.
  // Preserve the original action slot when Chameleons substitute another action.
  return command.type === "resolve" && command.power?.action
    ? { ...command, slot: command.slot ?? command.action, action: command.power.action }
    : command;
}
/** Adapt public Event targets without changing the frozen HAL/Skynet policies. */
function currentEventCommand(g: Game, command: Command): Command {
  if (!revisedEventChoices(g)) return command;
  if (g.pending?.kind === "animal" && g.pending.stage === "event" &&
      command.type === "animal" && command.mode === "apply" &&
      !elephantEventModes(g).includes("apply"))
    return { type: "animal", mode: "normal" };
  if (g.pending?.kind !== "eventChoice" || g.pending.event !== "event.multicultural-tension")
    return command;
  if (!g.players[g.turn].reserve) return { type: "eventChoice", skip: true };
  const options = multiculturalTargets(g)
    .map(o => ({ ...o, planetState: system(g, o.system).planets.find(q => q.id === o.planet)! }))
    .filter(o => settlementSpace(g, o.planetState) > 0)
    .sort((a, b) => Number(a.planetState.owners[g.turn] > 0) - Number(b.planetState.owners[g.turn] > 0)
      || settlementSpace(g, b.planetState) - settlementSpace(g, a.planetState));
  return options.length ? { type: "eventChoice", system: options[0].system }
    : { type: "eventChoice", skip: true };
}
function chooseExpansionCommand(g: Game): Command {
  const p = g.players[g.turn],
    pending = g.pending;
  if (pending?.kind === "sparkly") {
    if (pending.flow) {
      const placements = sparklyFlow(pending.flow, undefined, (z) =>
        z.startsWith("settlements:")
          ? 5
          : z.startsWith("ships:")
            ? 4
            : z === "reserve"
              ? 2
              : 0,
      );
      if (placements) return { type: "sparkly", placements };
    }
    let left = 5;
    const placements: Record<string, number> = {};
    const entries = Object.entries(pending.bounds).sort(([a], [b]) => {
      const value = (z: string) =>
        z.startsWith("settlements:")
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
        const options = g.systems.filter((s) =>
          g.players.some((q) => q.id !== p.id && q.home === s.id),
        );
        const s = options.sort(
          (a, b) =>
            a.planets.find((q) => q.home)!.owners[p.id] -
            b.planets.find((q) => q.home)!.owners[p.id],
        )[0];
        return {
          type: "animal",
          system: s.id,
          planet: s.planets.find((q) => q.home)!.id,
          amount: 1,
        };
      }
      if (animal === "dolphins")
        return { type: "animal", ...dolphinOptions(g)[0] };
      if (animal === "storks") {
        const destination = storkSetupSystems(g).sort(
          (a, b) =>
            b.planets.filter((q) => !q.home).length -
            a.planets.filter((q) => !q.home).length,
        )[0];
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
        options.sort(
          (a, b) =>
            (preference.includes(b)
              ? 20 - preference.indexOf(b)
              : Number(CARD_MAP[b].cost) / 2) -
            (preference.includes(a)
              ? 20 - preference.indexOf(a)
              : Number(CARD_MAP[a].cost) / 2),
        );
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
        mode:
          p.reserve > 0
            ? negative.includes(g.activeEvent!.id)
              ? "ignore"
              : "apply"
            : "normal",
      };
    }
    if (pending.stage === "reward") {
      if (animal === "minks")
        return { type: "animal", amount: Math.min(3, p.reserve) };
      const s = system(g, pending.system!);
      const planet = s.planets
        .filter((q) => settlementSpace(g, q, p.id) > 0)
        .sort(
          (a, b) => Number(b.owners[p.id] === 0) - Number(a.owners[p.id] === 0),
        )[0];
      return planet && p.reserve
        ? { type: "animal", planet: planet.id }
        : { type: "animal", skip: true };
    }
    if (pending.stage === "action") return { type: "animal", skip: true };
  }
  if (g.phase === "homes" && !pending)
    return { type: "home", system: legalHomeSystems(g)[0].id };
  if (
    g.simultaneous?.stage === "resolve" &&
    g.simultaneous.frames[p.id]?.choosePower
  ) {
    const choice = g.simultaneous.choices[p.id],
      s = system(g, choice.system);
    return choice.action === "attack" &&
      !p.tribe!.actions.includes("produce") &&
      !forcedInvestment(g, "produce") &&
      production(g, s) > 1
      ? { type: "simPower", action: "produce" }
      : { type: "simPower", skip: true };
  }
  const command = chooseComputerCommand(g);
  if (
    command.type === "allocate" &&
    g.phase === "reinforce" &&
    hasAnimal(g, p.id, "storks")
  ) {
    const target = reinforcementSystems(g).sort(
      (a, b) =>
        b.planets.filter(
          (q) =>
            !q.blocked && !q.owners[p.id] && settlementSpace(g, q, p.id) > 0,
        ).length -
        a.planets.filter(
          (q) =>
            !q.blocked && !q.owners[p.id] && settlementSpace(g, q, p.id) > 0,
        ).length,
    )[0];
    const amount = Object.values(command.ships).reduce((a, b) => a + b, 0);
    return { ...command, ships: { [target.id]: amount } };
  }
  if (
    (command.type === "resolve" || command.type === "act") &&
    command.attack
  ) {
    const target =
        command.type === "resolve" ? command.system : g.context!.system,
      s = system(g, target);
    const a = command.attack;
    for (const [id, n] of Object.entries(a.ships))
      a.ships[id] = Math.min(n, ordinaryShips(g, Number(id), s.id));
    for (const [pid, targets] of Object.entries(a.settlements))
      for (const [id, n] of Object.entries(targets))
        targets[id] = Math.min(
          n,
          (s.planets.find((q) => q.id === pid)?.owners[Number(id)] ?? 0) -
            sparklyAt(g.players[Number(id)], `settlements:${pid}`),
        );
    for (const targets of Object.values(a.settlements))
      for (const id of Object.keys(targets))
        if (patrolBlocks(g, s, Number(id), a.ships[id] ?? 0)) targets[id] = 0;
    const available = ordinaryShips(g, p.id, s.id);
    while (
      attackCost(
        g,
        Object.values(a.ships).reduce((x, y) => x + y, 0),
        Object.values(a.settlements)
          .flatMap((x) => Object.values(x))
          .reduce((x, y) => x + y, 0),
      ) > available
    ) {
      const entry = Object.entries(a.ships).find(([, n]) => n > 0);
      if (entry) a.ships[entry[0]]--;
      else {
        const entries = Object.values(a.settlements).find((x) =>
          Object.values(x).some((n) => n > 0),
        );
        if (!entries) break;
        const id = Object.keys(entries).find((id) => entries[id] > 0)!;
        entries[id]--;
      }
    }
    a.sacrifice = Math.min(a.sacrifice, available);
  }
  // Spend a Chameleon slot when an otherwise empty action can become productive.
  if (
    command.type === "resolve" &&
    !g.simultaneous &&
    command.invest &&
    hasAnimal(g, p.id, "chameleons") &&
    p.reserve > 0
  ) {
    const s = system(g, command.system),
      used = p.tribe!.actions;
    if (
      !used.includes("produce") &&
      !forcedInvestment(g, "produce") &&
      production(g, s) > 1
    )
      return { ...command, invest: false, power: { action: "produce" } };
    if (
      !used.includes("settle") &&
      s.ships[p.id] > 0 &&
      s.planets.some((q) => settlementSpace(g, q, p.id) > 0)
    )
      return { ...command, invest: false, power: { action: "settle" } };
  }
  // Newts can redirect an idle action into a productive face-up system.
  if (
    command.type === "resolve" &&
    command.invest &&
    hasAnimal(g, p.id, "newts") &&
    p.reserve > 0 &&
    p.tribe!.tokens < 2 &&
    command.action === "produce" &&
    !forcedInvestment(g, "produce")
  ) {
    const target = g.systems
      .filter((s) => s.revealed && s.id !== command.system)
      .sort((a, b) => production(g, b) - production(g, a))[0];
    if (target && production(g, target) > 1)
      return { ...command, invest: false, power: { system: target.id } };
  }
  // Famine/Migration protection is public, so preserve opted-out Elephant pieces.
  if (
    command.type === "eventChoice" &&
    command.settlements &&
    g.activeEvent?.id === "event.migration"
  )
    for (const s of g.systems)
      for (const q of s.planets)
        for (const id of g.activeEvent.ignore ?? [])
          if (command.settlements[q.id])
            command.settlements[q.id][id] = q.owners[id];
  return command;
}
export function computerStrategy(g: Game, owner = g.turn) {
  return g.config.ultronComputerPlayers?.includes(computerActor(g, owner))
    ? !expanded(g) ? ULTRON_BASE_VERSION : extendedElephantEvents(g) ? ULTRON_VERSION : PREVIOUS_ULTRON_VERSION
    : baseStrategy(g, owner);
}
function chooseMove(game: Game, owner = computerDecisionOwner(game)) {
  if (
    owner !== null &&
    game.config.ultronComputerPlayers?.includes(computerActor(game, owner))
  )
    return {
      owner,
      command: expanded(game)
        ? ultronCommand(computerObservation(game, owner), expansionComputerCommand)
        : ultronBaseCommand(computerObservation(game, owner)),
    };
  if (!expanded(game)) return baseMove(game, owner);
  return owner === null
    ? null
    : {
        owner,
        command: expansionComputerCommand(computerObservation(game, owner)),
      };
}
export function computerMove(game: Game, owner = computerDecisionOwner(game)) {
  const move = chooseMove(game, owner);
  if (!move || !revisedEventChoices(game) ||
      (game.pending?.kind !== "eventChoice" && game.pending?.kind !== "animal"))
    return move;
  return { ...move, command: currentEventCommand(computerObservation(game, move.owner), move.command) };
}
