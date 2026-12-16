import { eventIs } from "./events.js";
import { cardTitle } from "./card-labels.js";
import { hasAnimal } from "./tribes.js";
import type { Action, Command, Game } from "./types.js";

export const ACTION_ORDER: readonly Action[] = [
  "move",
  "settle",
  "produce",
  "attack",
];
function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw Error(message);
}
export interface SimultaneousHooks {
  hasTech: (game: Game, player: number, tech: string) => boolean;
  log: (game: Game, message: string, player?: number | null) => void;
  economy: (game: Game) => void;
}
const order = (g: Game) =>
  Array.from(
    { length: g.players.length },
    (_, i) => (g.first + i) % g.players.length,
  );
const top = (g: Game, player: number) =>
  g.systems.some((s) => s.tokens.at(-1) === player);
export const simultaneousMode = (g: Game) =>
  g.config.actionMode === "simultaneous";
export const directSimultaneous = (g: Game) =>
  g.revision >= (g.simultaneousFlowFrom ?? 0);

function otherActionsBeforeAttacks(g: Game): number[] {
  const s = g.simultaneous;
  if (
    !s ||
    s.stage !== "resolve" ||
    g.simultaneousAttackOrderFrom === undefined ||
    g.revision < g.simultaneousAttackOrderFrom
  )
    return [];
  return s.participants.filter(
    (id) =>
      !s.frames[id].done &&
      !hasAnimal(g, id, "newts") &&
      (s.choices[id].action !== "attack" ||
        s.frames[id].chooseAction ||
        s.frames[id].choosePower),
  );
}

export function attackWaitingFor(g: Game, owner: number): number[] {
  const s = g.simultaneous,
    frame = s?.frames[owner];
  return s?.choices[owner]?.action === "attack" &&
    frame &&
    !frame.started &&
    !frame.done &&
    !frame.chooseAction
    ? otherActionsBeforeAttacks(g)
    : [];
}

export function simultaneousOwners(g: Game): number[] {
  if (g.pending?.kind === "sparkly") return [g.pending.owner];
  const s = g.simultaneous;
  if (!s) return [];
  if (s.stage === "insurance") return [g.turn];
  if (s.stage === "choose")
    return s.participants.filter((id) => !s.choices[id]);
  if (s.stage === "review")
    return s.participants.filter((id) => !s.reviewed.includes(id));
  let owners = s.participants.filter(
    (id) => s.frames[id] && !s.frames[id].done,
  );
  const reactions = owners.filter(
    (id) =>
      s.frames[id].pending?.kind === "animal" &&
      s.frames[id].pending?.stage === "reward",
  );
  if (reactions.length)
    return [
      ...new Set(
        reactions.map(
          (id) =>
            (
              s.frames[id].pending as Extract<
                NonNullable<Game["pending"]>,
                { kind: "animal" }
              >
            ).owner ?? id,
        ),
      ),
    ];
  if (owners.some((id) => !hasAnimal(g, id, "newts")))
    owners = owners.filter((id) => !hasAnimal(g, id, "newts"));
  if (!s.ordered) {
    if (!otherActionsBeforeAttacks(g).length) return owners;
    // Finish already-committed historical ATTACK effects, but do not start new ones.
    return owners.filter(
      (id) =>
        s.choices[id].action !== "attack" ||
        s.frames[id].chooseAction ||
        s.frames[id].choosePower ||
        s.frames[id].started,
    );
  }
  const position = (id: number) =>
    (id - g.first + g.players.length) % g.players.length;
  owners.sort(
    (a, b) =>
      Number(hasAnimal(g, a, "newts")) - Number(hasAnimal(g, b, "newts")) ||
      ACTION_ORDER.indexOf(s.choices[a].action) -
        ACTION_ORDER.indexOf(s.choices[b].action) ||
      position(a) - position(b),
  );
  return owners.slice(0, 1);
}
export function simultaneousFrameOwner(g: Game, owner: number): number {
  const s = g.simultaneous;
  return (
    s?.participants.find((id) => {
      const pending = s.frames[id]?.pending;
      return (
        s.frames[id] &&
        !s.frames[id].done &&
        pending?.kind === "animal" &&
        pending.stage === "reward" &&
        pending.owner === owner
      );
    }) ?? owner
  );
}
export function newtWaitingFor(g: Game, owner: number): number[] {
  return hasAnimal(g, owner, "newts") && g.simultaneous?.stage === "resolve"
    ? g.simultaneous.participants.filter(
        (id) => id !== owner && !g.simultaneous!.frames[id].done,
      )
    : [];
}
export function simultaneousKey(g: Game, owner: number): string | null {
  if (g.pending?.kind === "sparkly") return `sparkly:${g.revision}:${owner}`;
  const s = g.simultaneous;
  return s && s.stage !== "insurance"
    ? `sim:${g.round}:${s.wave}:${s.stage}:${owner}:${s.frames[simultaneousFrameOwner(g, owner)]?.version ?? 0}`
    : null;
}
/** Read-only actor view; applyCommand still owns the single independent state copy. */
export function actionView(g: Game, owner: number): Game {
  const s = g.simultaneous;
  if (!s || s.stage === "insurance" || g.pending?.kind === "sparkly") return g;
  const frame =
    s.stage === "resolve" ? s.frames[simultaneousFrameOwner(g, owner)] : null;
  return {
    ...g,
    turn: owner,
    pending: frame?.pending ?? null,
    context: frame?.context ?? null,
  };
}
export function canDeclareDependency(g: Game, owner: number): boolean {
  if (directSimultaneous(g)) return false;
  const s = g.simultaneous;
  return Boolean(
    s &&
      s.participants.includes(owner) &&
      !g.players[owner].forfeited &&
      (s.stage === "review" ||
        (s.stage === "resolve" &&
          Object.values(s.frames).every((f) => !f.started))),
  );
}
export function startSimultaneousWave(g: Game, hooks: SimultaneousHooks) {
  if (g.systems.every((s) => !s.tokens.length)) {
    delete g.simultaneous;
    g.pending = null;
    g.context = null;
    hooks.economy(g);
    return;
  }
  g.simultaneous = {
    wave: (g.simultaneous?.wave ?? 0) + 1,
    stage: "insurance",
    participants: [],
    choices: {},
    reviewed: [],
    dependencies: [],
    ordered: false,
    frames: {},
    insurance: order(g).filter(
      (id) =>
        !g.players[id].forfeited &&
        !top(g, id) &&
        g.systems.some((s) => s.tokens.includes(id)) &&
        hooks.hasTech(g, id, "insurance"),
    ),
  };
  nextSimultaneousInsurance(g, hooks);
}
export function nextSimultaneousInsurance(g: Game, hooks: SimultaneousHooks) {
  const s = g.simultaneous!;
  g.pending = null;
  g.context = null;
  const owner = s.insurance.shift();
  if (owner !== undefined) {
    if (g.players[owner].forfeited) {
      nextSimultaneousInsurance(g, hooks);
      return;
    }
    g.turn = owner;
    g.pending = { kind: "insurance", after: owner, remaining: 0 };
    hooks.log(
      g,
      `${cardTitle(g,"tech.insurance")}: no token is on top for this simultaneous turn. Choose a Credit or a Ship.`,
      owner,
    );
    return;
  }
  s.stage = "choose";
  s.participants = order(g).filter(
    (id) => !g.players[id].forfeited && top(g, id),
  );
  check(s.participants.length, "A token stack has no valid owner.");
  g.turn = s.participants[0];
  hooks.log(
    g,
    `Simultaneous turn ${s.wave}: eligible players choose a token and slot secretly.`,
    null,
  );
}
export function finishSimultaneousAction(g: Game, owner: number) {
  const frame = g.simultaneous!.frames[owner];
  check(frame, "No simultaneous action is active.");
  frame.done = true;
  frame.pending = null;
  frame.context = null;
  g.pending = null;
  g.context = null;
}
export function forfeitSimultaneous(g: Game, owner: number) {
  const s = g.simultaneous;
  if (!s) return;
  s.insurance = s.insurance.filter((id) => id !== owner);
  if (s.stage === "choose" || s.stage === "review") {
    s.participants = s.participants.filter((id) => id !== owner);
    if (s.stage === "choose") delete s.choices[owner];
    delete s.frames[owner];
  } else if (
    s.stage === "resolve" &&
    s.frames[owner] &&
    !s.frames[owner].started
  ) {
    s.frames[owner].done = true;
  }
}
export function handleSimultaneousCommand(
  g: Game,
  owner: number,
  command: Command,
  hooks: SimultaneousHooks,
): boolean {
  if (
    ![
      "simSelect",
      "simReady",
      "simDependency",
      "simAction",
      "simPower",
    ].includes(command.type)
  )
    return false;
  const s = g.simultaneous;
  check(g.phase === "actions" && s, "No simultaneous turn is waiting.");
  if (command.type === "simPower") {
    const frame = s.frames[owner],
      p = g.players[owner];
    check(
      s.stage === "resolve" &&
        frame?.choosePower &&
        !frame.started &&
        !frame.done &&
        hasAnimal(g, owner, "chameleons"),
      "Choose a Chameleon action before resolving the action.",
    );
    if (command.skip) {
      delete s.choices[owner].power;
      s.choices[owner].action = s.choices[owner].slot;
    } else {
      check(
        command.action &&
          ACTION_ORDER.includes(command.action) &&
          p.reserve > 0 &&
          !p.tribe!.actions.includes(command.action),
        "Choose an unused Chameleon slot and a Reserve rocket.",
      );
      s.choices[owner].power = { action: command.action! };
      s.choices[owner].action = command.action!;
    }
    delete frame.choosePower;
    if (!command.skip) delete frame.chooseAction;
    frame.version++;
  } else if (command.type === "simSelect") {
    check(
      s.stage === "choose" &&
        s.participants.includes(owner) &&
        !s.choices[owner],
      "Lock a secret choice only once per simultaneous turn.",
    );
    const system = g.systems.find((system) => system.id === command.system);
    check(
      system?.tokens.at(-1) === owner,
      "Choose a stack with your token on top.",
    );
    check(
      ACTION_ORDER.includes(command.slot) &&
        !g.players[owner].used.includes(command.slot),
      "Choose an unused action slot.",
    );
    s.choices[owner] = {
      system: command.system,
      slot: command.slot,
      action: command.slot,
    };
    hooks.log(g, "Locked a secret token/slot choice.", owner);
  } else if (command.type === "simReady") {
    check(!directSimultaneous(g), "The review step is no longer used.");
    check(
      s.stage === "review" &&
        s.participants.includes(owner) &&
        !s.reviewed.includes(owner),
      "Review this reveal only once.",
    );
    const action = command.action ?? s.choices[owner].slot;
    check(
      ACTION_ORDER.includes(action) &&
        (action === s.choices[owner].slot || eventIs(g, "flexibility", owner)),
      "Only Flexibility permits a different performed action.",
    );
    s.choices[owner].action = action;
    s.reviewed.push(owner);
    if (command.dependency) {
      s.ordered = true;
      s.dependencies.push(owner);
    }
    hooks.log(
      g,
      command.dependency
        ? "Declared a dependency: the whole group will resolve in action order."
        : "Ready to resolve the revealed actions.",
      owner,
    );
  } else if (command.type === "simDependency") {
    check(
      !directSimultaneous(g),
      "Dependency declarations are no longer available.",
    );
    check(
      command.wave === s.wave && canDeclareDependency(g, owner),
      "Declare a dependency before any action in this reveal starts.",
    );
    s.ordered = true;
    if (!s.dependencies.includes(owner)) s.dependencies.push(owner);
    hooks.log(
      g,
      "Declared a dependency: the whole group will resolve in action order.",
      owner,
    );
  } else if (command.type === "simAction") {
    const frame = s.frames[owner];
    check(
      directSimultaneous(g) &&
        s.stage === "resolve" &&
        frame?.chooseAction &&
        !frame.started &&
        !frame.done &&
        eventIs(g, "flexibility", owner) &&
        ACTION_ORDER.includes(command.action),
      "Only the Flexibility selector may choose a performed action here.",
    );
    s.choices[owner].action = command.action;
    delete frame.chooseAction;
    hooks.log(
      g,
      `Flexibility: chose ${command.action.toUpperCase()} using the reserved ${s.choices[owner].slot.toUpperCase()} slot.`,
      owner,
    );
  }
  return true;
}
export function advanceSimultaneous(g: Game, hooks: SimultaneousHooks) {
  const s = g.simultaneous;
  if (
    !s ||
    g.pending?.kind === "sparkly" ||
    g.phase !== "actions" ||
    s.stage === "insurance"
  )
    return;
  if (!s.participants.length) {
    startSimultaneousWave(g, hooks);
    return;
  }
  if (s.stage === "choose" && s.participants.every((id) => s.choices[id])) {
    for (const id of s.participants) {
      const choice = s.choices[id],
        system = g.systems.find((system) => system.id === choice.system)!;
      check(
        system.tokens.at(-1) === id,
        "A selected stack changed before reveal.",
      );
      system.tokens.pop();
      g.players[id].used.push(choice.slot);
      (g.players[id].slotOwners ??= {})[choice.slot] = id;
      s.frames[id] = {
        pending: null,
        context: null,
        started: false,
        done: false,
        version: 0,
        ...(hasAnimal(g, id, "chameleons") &&
        g.players[id].reserve > 0 &&
        g.players[id].tribe!.actions.length < 4
          ? { choosePower: true }
          : {}),
        ...(directSimultaneous(g) && eventIs(g, "flexibility", id)
          ? { chooseAction: true }
          : {}),
      };
    }
    s.stage = directSimultaneous(g) ? "resolve" : "review";
    hooks.log(
      g,
      `Revealed all token/slot choices for simultaneous turn ${s.wave}.`,
      null,
    );
  }
  if (
    s.stage === "review" &&
    s.participants.every((id) => s.reviewed.includes(id))
  )
    s.stage = "resolve";
  if (
    s.stage === "resolve" &&
    s.participants.every((id) => s.frames[id].done)
  ) {
    startSimultaneousWave(g, hooks);
    return;
  }
  const owner = simultaneousOwners(g)[0];
  check(owner !== undefined, "The simultaneous turn has no decision owner.");
  g.turn = owner;
  const frame = s.frames[simultaneousFrameOwner(g, owner)];
  g.pending = s.stage === "resolve" ? frame.pending : null;
  g.context = s.stage === "resolve" ? frame.context : null;
}
/** Upgrade only unresolved flow; committed actions and historical logs stay intact. */
export function upgradeSimultaneous(g: Game, hooks: SimultaneousHooks) {
  const s = g.simultaneous;
  if (!s || !directSimultaneous(g)) return;
  let changed = false;
  if (s.stage === "review") {
    const flex =
      g.activeEvent?.id === "event.flexibility" ? g.activeEvent.owner : -1;
    if (
      s.participants.includes(flex) &&
      !s.reviewed.includes(flex) &&
      !s.frames[flex].started
    )
      s.frames[flex].chooseAction = true;
    s.stage = "resolve";
    changed = true;
  }
  if (s.ordered || s.dependencies.length) {
    s.ordered = false;
    s.dependencies = [];
    changed = true;
  }
  if (changed) advanceSimultaneous(g, hooks);
}

export function assertSimultaneous(g: Game) {
  const s = g.simultaneous;
  if (!s) return;
  check(
    simultaneousMode(g) && g.phase === "actions",
    "Simultaneous state is outside ACTIONS.",
  );
  check(
    Number.isInteger(s.wave) &&
      s.wave > 0 &&
      new Set(s.participants).size === s.participants.length,
    "Invalid simultaneous turn.",
  );
  for (const owner of s.participants) {
    check(g.players[owner], "Unknown simultaneous participant.");
    const choice = s.choices[owner];
    if (choice) {
      check(
        g.systems.some((system) => system.id === choice.system) &&
          ACTION_ORDER.includes(choice.slot) &&
          ACTION_ORDER.includes(choice.action),
        "Invalid simultaneous choice.",
      );
      if (s.stage !== "choose")
        check(
          g.players[owner].used.includes(choice.slot),
          "A revealed slot must remain reserved.",
        );
    }
    const frame = s.frames[owner];
    if (frame)
      check(
        !frame.context || frame.context.actor === owner,
        "A simultaneous action belongs to another player.",
      );
  }
}
