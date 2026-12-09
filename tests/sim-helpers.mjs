import { setup, step, applyCommand, botCommand } from "./helpers.mjs";
import {
  actionView,
  simultaneousOwners,
} from "../work/compiled/simultaneous.js";
export function planned(count = 2, overrides = {}) {
  let g = setup(count, 78, {
    techPreset: "random",
    events: "simpler",
    scenario: "standard",
    actionMode: "simultaneous",
    ...overrides,
  });
  while (g.phase === "plan")
    g = step(g, { type: "plan", system: g.players[g.turn].home });
  return g;
}
export function choose(g, actions = ["move", "settle", "produce", "attack"]) {
  for (const owner of [...simultaneousOwners(g)]) {
    const slot = actions.find(
      (action) => !g.players[owner].used.includes(action),
    );
    g = applyCommand(g, owner, {
      type: "simSelect",
      system: g.systems.find((s) => s.tokens.at(-1) === owner).id,
      slot,
    });
  }
  return g;
}
export function ready(g, dependency = false) {
  if (g.simultaneous?.stage !== "review") return g;
  for (const owner of [...simultaneousOwners(g)])
    g = applyCommand(g, owner, { type: "simReady", dependency });
  return g;
}
export function simBot(g) {
  const owner = simultaneousOwners(g)[0] ?? g.turn,
    view = actionView(g, owner),
    s = g.simultaneous;
  if (s?.stage === "choose")
    return {
      owner,
      command: {
        type: "simSelect",
        system: g.systems.find((system) => system.tokens.at(-1) === owner).id,
        slot: ["move", "settle", "produce", "attack"].find(
          (a) => !g.players[owner].used.includes(a),
        ),
      },
    };
  if (s?.stage === "review")
    return {
      owner,
      command: { type: "simReady", dependency: g.round % 2 === 0 },
    };
  if (s?.stage === "resolve" && s.frames[owner].chooseAction)
    return {
      owner,
      command: { type: "simAction", action: s.choices[owner].slot },
    };
  if (s?.stage === "resolve" && !view.pending)
    return {
      owner,
      command: { type: "resolve", ...s.choices[owner], invest: true },
    };
  return { owner, command: botCommand(view) };
}
