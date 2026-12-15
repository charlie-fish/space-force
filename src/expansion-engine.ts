import { ART, CARD_MAP, DIRECTIONS, IMPLEMENTED_TECHS } from "./content.js";
import { elephantEventModes } from "./events.js";
import {
  ANIMALS,
  ANIMAL_IDS,
  OBJECTIVES,
  OBJECTIVE_IDS,
  expanded,
  hasAnimal,
  revisedTribes,
  thirdTribes,
  tribeName,
  objectiveText,
  animalText,
  elephantMigrationCopies,
  migrationOptOutAllowed,
} from "./tribes.js";
import {
  player,
  system,
  shuffle,
  random,
  log,
  placeStartingPieces,
  acquireTechEffect,
  startAction,
  settlePlanet,
  resumeContinuation,
  resolveSelectedEvent,
  pauseReserve,
  notice,
  startActions,
} from "./engine.js";
import type {
  Action,
  ActionChoices,
  Command,
  Continuation,
  Game,
  System,
} from "./types.js";

const check = (ok: unknown, message: string) => {
  if (!ok) throw Error(message);
};
const order = (g: Game) =>
  g.players.map((_, i) => (g.first + i) % g.players.length);
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));
export function initializeTribes(g: Game) {
  const objectives = shuffle(g, OBJECTIVE_IDS),
    animals = shuffle(g, ANIMAL_IDS);
  g.players.forEach((p, i) => {
    p.tribe = {
      objective: objectives[i],
      animal: animals[i],
      tokens: 0,
      actions: [],
    };
    if (animals[i] === "rats") p.reserve += revisedTribes(g) ? 5 : 10;
    if (animals[i] === "tortoises") p.sparkly = { reserve: 5 };
  });
  g.expansion = { stage: "intro", queue: order(g), returns: [] };
  log(
    g,
    "Expansion: dealt one public Objective and one Power Animal to each player, without replacement.",
    null,
  );
  nextTribeIntro(g);
}
export function nextTribeIntro(g: Game) {
  const state = g.expansion!,
    next = state.queue.shift();
  if (next !== undefined) {
    g.turn = next;
    const p = player(g);
    g.pending = {
      kind: "ack",
      title: tribeName(p),
      messages: [
        `${OBJECTIVES[p.tribe!.objective].name}: ${objectiveText(g, p.tribe!.objective)} +3 points if met when the game ends.`,
        `${ANIMALS[p.tribe!.animal].name}: ${animalText(g, p.tribe!.animal)}`,
        ...g.players
          .filter((q) => q.id !== next)
          .map(
            (q) =>
              `${q.name}: ${tribeName(q)} — ${objectiveText(g, q.tribe!.objective)} ${animalText(g, q.tribe!.animal)}`,
          ),
      ],
      after: { kind: "tribeIntro" },
    };
    return;
  }
  state.stage = "homes";
  g.pending = null;
  g.turn = g.first;
  if (g.config.homeSystems === "symmetrical") {
    const homes = shuffle(
      g,
      g.systems.filter((s) => s.planets.some((p) => p.home)),
    );
    const dolphin = g.players.find((p) => p.tribe?.animal === "dolphins");
    if (
      dolphin &&
      !dolphinOptions(g, dolphin.id, homes[dolphin.id].id).length
    ) {
      const alternatives = homes
        .map((s, i) => ({ s, i }))
        .filter(({ s }) => dolphinOptions(g, dolphin.id, s.id).length);
      const other = alternatives[Math.floor(random(g) * alternatives.length)].i;
      [homes[dolphin.id], homes[other]] = [homes[other], homes[dolphin.id]];
    }
    g.players.forEach((p) => {
      placeStartingPieces(g, p, homes[p.id]);
      log(
        g,
        `Assigned ${homes[p.id].name ?? ART.systems[homes[p.id].template].name} as home.`,
        p.id,
      );
    });
    beginTribeSetup(g);
  }
}
export function dolphinOptions(
  g: Game,
  id = g.turn,
  home = player(g, id).home,
) {
  if (!home) return [];
  const h = system(g, home);
  return DIRECTIONS.map(([q, r]) => ({ q: h.q + q, r: h.r + r })).filter(
    (cell) =>
      !g.systems.some((s) => s.q === cell.q && s.r === cell.r) &&
      g.systems
        .filter((s) =>
          DIRECTIONS.some(([q, r]) => s.q === cell.q + q && s.r === cell.r + r),
        )
        .every((s) => s.id === home),
  );
}
export function legalHomeSystems(g: Game, id = g.turn) {
  const available = g.systems.filter(
    (s) =>
      s.revealed &&
      s.planets.some((p) => p.home) &&
      !g.players.some((p) => p.home === s.id),
  );
  if (!expanded(g)) return available;
  const dolphins = g.players.find(
    (p) => p.tribe?.animal === "dolphins" && !p.home,
  );
  return available.filter((s) =>
    hasAnimal(g, id, "dolphins")
      ? dolphinOptions(g, id, s.id).length > 0
      : !dolphins ||
        available.some(
          (other) =>
            other.id !== s.id &&
            dolphinOptions(g, dolphins.id, other.id).length,
        ),
  );
}
export function beginTribeSetup(g: Game) {
  g.expansion!.stage = "powers";
  g.expansion!.queue = order(g);
  nextTribeSetup(g);
}
function placeDolphinSystem(g: Game, cell: { q: number; r: number }) {
  const p = player(g);
  const art =
      ART.systems[
        g.config.dolphinArtwork === "two-planets"
          ? "system.dolphin-v3"
          : g.config.dolphinArtwork === "current" ||
              g.config.dolphinArtwork === "three-planets"
            ? "system.dolphin-v2"
            : "system.dolphin"
      ],
    id = `dolphin-${p.id}`;
  g.systems.push({
    id,
    template: art.id,
    name: "Dolphin",
    q: cell.q,
    r: cell.r,
    role: "dolphin",
    revealed: true,
    rotation: 0,
    planets: art.planets.map((q, i) => ({
      id: `${id}.p${i}`,
      capacity: q.capacity,
      home: q.home,
      x: q.x,
      y: q.y,
      owners: g.players.map(() => 0),
      explore: null,
      blocked: false,
    })),
    ships: g.players.map(() => 0),
    tokens: [],
    extraHoles: 0,
    extraWarp: false,
    extraEdges: [],
  });
  log(
    g,
    `Dolphins: added the Dolphin System with ${art.planets.length === 2 ? "two" : "three"} size-1 planets and a warp.`,
  );
}
export function nextTribeSetup(g: Game) {
  g.pending = null;
  g.context = null;
  let id: number | undefined;
  while ((id = g.expansion!.queue.shift()) !== undefined) {
    const animal = player(g, id).tribe!.animal;
    if (animal === "dolphins" && g.config.dolphinPlacement === "random") {
      g.turn = id;
      const options = dolphinOptions(g);
      check(options.length, "No valid Dolphin System position remains.");
      placeDolphinSystem(g, options[Math.floor(random(g) * options.length)]);
      continue;
    }
    if (["ants", "dolphins", "lions", "storks"].includes(animal)) {
      g.turn = id;
      g.pending = { kind: "animal", animal, stage: "setup" };
      return;
    }
  }
  g.expansion!.stage = "ready";
  g.phase = "plan";
  g.turn = g.first;
  log(g, "Tribe setup complete. Begin PLAN.", null);
}
export function lionTechOptions(g: Game, id = g.turn) {
  return IMPLEMENTED_TECHS.filter(
    (tech) =>
      Number(CARD_MAP[tech].cost) >= 6 &&
      Number(CARD_MAP[tech].cost) <= 10 &&
      !player(g, id).techs.includes(tech) &&
      !(
        tech === "tech.gravity-drive" && g.config.actionMode === "simultaneous"
      ) &&
      !(tech === "tech.foresight" && g.config.events === "simpler") &&
      !g.players.some((p) => p.id !== id && p.tribe?.lionTech === tech),
  );
}
export function reinforcementSystems(g: Game, id = g.turn) {
  return g.systems.filter((s) =>
    hasAnimal(g, id, "storks")
      ? s.revealed
      : s.id === player(g, id).home || s.planets.some((p) => p.owners[id] > 0),
  );
}
export function storkSetupSystems(g: Game, id = g.turn) {
  return revisedTribes(g)
    ? g.systems.filter((s) =>
        g.players.some((p) => p.id !== id && p.home === s.id),
      )
    : reinforcementSystems(g, id);
}
export function ensureSizeThree(g: Game, target: System) {
  if (
    !expanded(g) ||
    g.players.length !== 2 ||
    g.systems.filter((s) => !s.revealed).length !== 1 ||
    target.revealed ||
    g.systems.some(
      (s) =>
        (s.revealed || s.id === target.id) &&
        s.planets.some((p) => p.capacity === 3 && !p.blocked),
    )
  )
    return;
  const used = new Set(g.systems.map((s) => s.template));
  const choices = Object.values(ART.systems).filter(
    (t) =>
      t.homePlanetIndex === null &&
      !["system.asimov", "system.dolphin"].includes(t.id) &&
      !used.has(t.id) &&
      t.planets.some((p) => p.capacity === 3),
  );
  check(choices.length, "No unused legal size-3 system remains in the box.");
  const art = choices[Math.floor(random(g) * choices.length)];
  const old = ART.systems[target.template].name;
  target.template = art.id;
  target.planets = art.planets.map((p, i) => ({
    id: `${target.id}.p${i}`,
    capacity: p.capacity,
    home: p.home,
    x: p.x,
    y: p.y,
    owners: g.players.map(() => 0),
    explore: null,
    blocked: false,
  }));
  log(
    g,
    `Diverse two-player safeguard: exchanged ${old} for ${art.name} from the box, ensuring a size-3 planet.`,
    null,
  );
}
export function adjustAnimalAction(
  g: Game,
  action: Action,
  active: string,
  source?: string,
  choices?: ActionChoices,
) {
  const p = player(g),
    animal = p.tribe?.animal;
  if (!animal || !["chameleons", "newts"].includes(animal)) return false;
  const available =
    p.reserve > 0 &&
    (animal === "chameleons"
      ? p.tribe!.actions.length < 4
      : p.tribe!.tokens < 2);
  if (choices?.power) {
    check(
      available && !choices.invest,
      "An unused power slot and a Reserve rocket are required.",
    );
    const replacement = choices.power.action ?? action,
      target = choices.power.system ?? active;
    if (animal === "chameleons") {
      check(
        choices.power.action && !p.tribe!.actions.includes(replacement),
        "Choose an unused Chameleon action slot.",
      );
      p.tribe!.actions.push(replacement);
    } else
      check(
        target !== active && system(g, target).revealed,
        "Newts need a different face-up system.",
      );
    p.reserve--;
    p.tribe!.tokens++;
    log(
      g,
      `${ANIMALS[animal].name}: used a card slot to ${replacement.toUpperCase()} in ${ART.systems[system(g, target).template].name}.`,
    );
    startAction(
      g,
      replacement,
      target,
      source,
      { ...choices, power: undefined },
      true,
    );
    return true;
  }
  if (available && source && !choices) {
    g.pending = {
      kind: "animal",
      animal,
      stage: "action",
      action,
      system: active,
      source,
    };
    return true;
  }
  return false;
}
export function beginAnimalReward(
  g: Game,
  after: Extract<Continuation, { kind: "animalReward" }>,
) {
  if (player(g, after.owner).forfeited) {
    resumeContinuation(g, after.after);
    return;
  }
  const restore: Continuation = {
    kind: "animalReturn",
    turn: g.turn,
    context: clone(g.context),
    after: after.after,
  };
  g.turn = after.owner;
  g.context = null;
  g.pending = {
    kind: "animal",
    animal: after.animal,
    stage: "reward",
    owner: after.owner,
    system: after.system,
    after: restore,
  };
}
export function handleAnimalCommand(
  g: Game,
  command: Extract<Command, { type: "animal" }>,
) {
  check(g.pending?.kind === "animal", "No Power Animal decision is pending.");
  const pending = g.pending as Extract<
      NonNullable<Game["pending"]>,
      { kind: "animal" }
    >,
    p = player(g),
    tribe = p.tribe!;
  check(
    tribe?.animal === pending.animal,
    "This Power Animal does not belong to the active player.",
  );
  if (pending.stage === "setup") {
    if (pending.animal === "ants") {
      const s = system(g, command.system!),
        planet = s.planets.find((q) => q.id === command.planet && q.home);
      const remaining =
          3 -
          g.systems
            .flatMap((s) => s.planets)
            .reduce((n, q) => n + q.owners[p.id], 0),
        amount = command.amount ?? 1;
      check(
        g.players.some((other) => other.id !== p.id && other.home === s.id) &&
          planet,
        "Ants choose an opponent's home planet.",
      );
      check(
        Number.isInteger(amount) &&
          amount > 0 &&
          amount <= remaining &&
          planet!.owners.reduce((a, b) => a + b, 0) + amount <=
            planet!.capacity,
        "Choose a settlement allocation that fits.",
      );
      p.reserve -= amount;
      planet!.owners[p.id] += amount;
      log(
        g,
        `Ants: placed ${amount} Settlement(s) on an opponent home planet.`,
      );
      if (remaining === amount) nextTribeSetup(g);
    } else if (pending.animal === "storks") {
      const entries = Object.entries(command.ships ?? {});
      check(
        entries.reduce((n, [, v]) => n + v, 0) === 3,
        "Place all three starting Ships.",
      );
      for (const [id, n] of entries) {
        check(
          Number.isInteger(n) &&
            n >= 0 &&
            (n === 0 || storkSetupSystems(g).some((s) => s.id === id)),
          revisedTribes(g)
            ? "Place the three additional Stork Ships in opponent home systems."
            : "Storks need face-up systems.",
        );
        system(g, id).ships[p.id] += n;
        p.reserve -= n;
      }
      log(
        g,
        revisedTribes(g)
          ? "Storks: placed three additional Ships in opponent home systems, alongside three Ships at home."
          : "Storks: placed three starting Ships in face-up systems.",
      );
      nextTribeSetup(g);
    } else if (pending.animal === "dolphins") {
      check(
        dolphinOptions(g).some((o) => o.q === command.q && o.r === command.r),
        "The Dolphin System must border only your home.",
      );
      placeDolphinSystem(g, { q: command.q!, r: command.r! });
      nextTribeSetup(g);
    } else if (pending.animal === "lions") {
      const tech = command.tech!;
      check(
        lionTechOptions(g).includes(tech),
        "Choose a legal starting Tech worth 6–10.",
      );
      const cost = Number(CARD_MAP[tech].cost),
        markers = thirdTribes(g)
          ? 3
          : revisedTribes(g)
            ? cost === 6
              ? 1
              : cost <= 8
                ? 2
                : 3
            : cost <= 7
              ? 1
              : cost <= 9
                ? 2
                : 3;
      check(
        p.reserve >= markers,
        "Not enough Reserve for the Lions' ownership markers.",
      );
      p.reserve -= markers;
      p.techs.push(tech);
      tribe.lionTech = tech;
      tribe.lionMarkers = markers;
      if (g.market.includes(tech)) {
        const choices = IMPLEMENTED_TECHS.filter(
          (id) =>
            id !== tech &&
            !g.market.includes(id) &&
            !(
              id === "tech.gravity-drive" &&
              g.config.actionMode === "simultaneous"
            ) &&
            !(id === "tech.foresight" && g.config.events === "simpler"),
        );
        g.market[g.market.indexOf(tech)] = shuffle(g, choices)[0];
      }
      log(
        g,
        `Lions: claimed exclusive ${CARD_MAP[tech].title}, marked with ${markers} rocket(s).`,
      );
      g.expansion!.setupTech = true;
      g.pending = null;
      acquireTechEffect(g, tech);
    }
    return;
  }
  if (pending.stage === "action") {
    g.pending = null;
    const power = command.skip
      ? undefined
      : pending.animal === "chameleons"
        ? { action: command.action }
        : { system: command.system };
    if (power)
      adjustAnimalAction(g, pending.action!, pending.system!, pending.source, {
        power,
      });
    else
      startAction(
        g,
        pending.action!,
        pending.system!,
        pending.source,
        undefined,
        true,
      );
    return;
  }
  if (pending.stage === "reward") {
    g.pending = null;
    if (pending.animal === "minks") {
      const wanted = command.skip ? 0 : (command.amount ?? 3);
      check(
        Number.isInteger(wanted) && wanted >= 0 && wanted <= 3,
        "Choose up to three Credits.",
      );
      const amount = Math.min(wanted, p.reserve);
      p.reserve -= amount;
      p.credits += amount;
      log(g, `Minks: gained ${amount} Credits from Reserve.`);
      if (amount < wanted) {
        if (
          !pauseReserve(
            g,
            p.id,
            "Minks",
            wanted,
            wanted - amount,
            { kind: "credits" },
            pending.after!,
          )
        )
          notice(
            g,
            "Reserve limit",
            ["Minks: your Reserve cannot supply all the chosen Credits."],
            pending.after!,
          );
      } else resumeContinuation(g, pending.after!);
    } else if (pending.animal === "pangolins") {
      if (command.skip) {
        log(g, "Pangolins: declined or had no Reserve available.");
        resumeContinuation(g, pending.after!);
        return;
      }
      check(
        p.reserve > 0,
        "Pangolins need a Reserve rocket; use Flexible economy or decline.",
      );
      const s = system(g, pending.system!),
        planet = s.planets.find((q) => q.id === command.planet);
      check(planet, "Choose a planet in the attacked system.");
      g.expansion!.returns.push(pending.after!);
      settlePlanet(g, s, planet!, 1, "reserve", "animal");
    }
    return;
  }
  if (pending.stage === "event") handleElephantChoice(g, command);
}

const FORBIDDEN_ELEPHANT = new Set([
  "event.ragnarok",
  "event.cyber-attack",
  "event.galactic-summit",
  "event.prophecy",
  "event.technological-singularity",
]);
export function startElephantDecisions(g: Game, event: string) {
  if (!expanded(g) || FORBIDDEN_ELEPHANT.has(event)) return false;
  const queue = order(g).filter(
    (id) =>
      hasAnimal(g, id, "elephants") &&
      !player(g, id).forfeited &&
      player(g, id).tribe!.tokens < 2,
  );
  if (!queue.length) return false;
  g.expansion!.elephants = queue;
  g.expansion!.selectingEvent = event;
  nextElephant(g);
  return true;
}
function nextElephant(g: Game) {
  const next = g.expansion!.elephants!.shift();
  if (next === undefined) {
    delete g.expansion!.elephants;
    const event = g.expansion!.selectingEvent!;
    delete g.expansion!.selectingEvent;
    g.turn = g.activeEvent!.owner;
    applySelectedEvent(g, event);
    return;
  }
  g.turn = next;
  g.pending = { kind: "animal", animal: "elephants", stage: "event" };
}
function handleElephantChoice(
  g: Game,
  command: Extract<Command, { type: "animal" }>,
) {
  const p = player(g),
    mode = command.skip ? "normal" : (command.mode ?? "normal");
  check(elephantEventModes(g).includes(mode),
    "The Event already applies to its selecting player. Use the normal effect or opt out.");
  check(
    !elephantMigrationCopies(g) || migrationOptOutAllowed(g) || mode !== "ignore",
    "For Migration, Elephants may resolve an additional Migration or keep the normal Event rules; their Settlements are not protected.",
  );
  if (mode !== "normal") {
    check(
      p.reserve > 0 && p.tribe!.tokens < 2,
      "An unused Elephant slot and Reserve rocket are required.",
    );
    p.reserve--;
    p.tribe!.tokens++;
    const field = mode === "apply" ? "apply" : "ignore";
    (g.activeEvent![field] ??= []).push(p.id);
    log(
      g,
      elephantMigrationCopies(g)
        ? mode === "apply"
          ? "Elephants: resolve an additional Migration, choosing two face-up systems and redistributing all Settlements between them."
          : "Elephants: keep your Settlements fixed during Migration; all other Settlements may still be redistributed."
        : `Elephants: ${mode === "apply" ? "apply" : "ignore"} ${CARD_MAP[g.activeEvent!.id].title} for yourself.`,
    );
  }
  nextElephant(g);
}
export function applySelectedEvent(g: Game, event: string) {
  resolveSelectedEvent(g, event);
}
export function nextScrambler(g: Game) {
  const next = g.expansion?.scramblers?.shift();
  if (next === undefined) {
    startActions(g);
    return;
  }
  g.turn = next;
  g.pending = { kind: "scrambler" };
}
