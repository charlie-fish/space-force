import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { ART } from "../work/compiled/content.js";
import {
  createGame,
  applyCommand,
  assertInvariants,
  replayGame,
  system,
  production,
  settlementSpace,
  canMove,
  warp,
  edges,
  blackHoles,
} from "../work/compiled/engine.js";
import { computerMove } from "../work/compiled/computer-expansion.js";
import {
  rotatePoint,
  HEX_WIDTH,
  blackHolePositions,
} from "../work/compiled/geometry.js";
import { restoreGame } from "../work/compiled/persistence.js";
import { harness } from "./ui-harness.mjs";
import old from "./fixtures/expansion1-dolphin-checkpoint.json" with { type: "json" };
const art = ART.systems["system.dolphin-v2"];
function setup() {
  let g = createGame(3, 0, [], {
    edition: "expansion",
    techPreset: "random",
    scenario: "standard",
    events: "full",
  });
  for (let n = 0; g.phase === "homes" && n < 60; n++) {
    const m = computerMove(g, g.turn);
    g = applyCommand(g, m.owner, m.command);
  }
  assert.equal(g.phase, "plan");
  return g;
}
const dolphin = (g) => g.systems.find((s) => s.role === "dolphin");
const tile = (id) => `#galaxy .system[data-system="${id}"]`;
const point = (a, b) => {
  assert.ok(Math.abs(a - b) < 1e-6, `${a} != ${b}`);
};
function actions() {
  const g = setup(),
    s = dolphin(g);
  g.phase = "actions";
  g.turn = 0;
  g.pending = null;
  g.context = null;
  for (const p of g.players) p.unplaced = 0;
  for (const t of g.systems) t.tokens = [];
  s.tokens = [0];
  system(g, g.players[1].home).tokens = [1, 2];
  return g;
}

test("approved Dolphin art has exactly three size-one planets, a sun and one warp, with no home, belt or black hole", () => {
  const file = new URL(`../public${art.image.slice(1)}`, import.meta.url);
  assert.equal(
    statSync(file).size,
    art.bytes ??
      JSON.parse(readFileSync("src/art-data.json")).systems[art.id].bytes,
  );
  assert.equal(readFileSync(file).subarray(0, 4).toString(), "RIFF");
  assert.equal(art.planets.length, 3);
  assert.equal(art.homePlanetIndex, null);
  assert.ok(
    art.planets.every(
      (p) => p.capacity === 1 && !p.home && p.settlementSlots.length === 1,
    ),
  );
  assert.equal(art.fixedWarps.length, 1);
  assert.deepEqual(art.blockedEdges, []);
  assert.deepEqual(art.fixedBlackHoles, []);
  // Independently measured grey socket centres on the approved 1167x1347 image.
  const measured = [
    [318.624, 422.287],
    [858.964, 474.973],
    [239.267, 779.996],
  ];
  art.planets.forEach((p, i) => {
    assert.ok(Math.abs(p.settlementSlots[0].x * 1167 - measured[i][0]) < 0.01);
    assert.ok(Math.abs(p.settlementSlots[0].y * 1347 - measured[i][1]) < 0.01);
  });
});
test("fresh games use the approved tile while both Dolphin assets stay out of the ordinary home and hidden pools", () => {
  for (let n = 2; n <= 7; n++) {
    const base = createGame(n, 17),
      expansion = createGame(n, 17, [], {
        edition: "expansion",
        techPreset: "random",
        scenario: "standard",
        events: "full",
      });
    assert.ok(
      !base.systems.some((s) => s.template.startsWith("system.dolphin")),
    );
    assert.ok(
      !expansion.systems.some((s) => s.template.startsWith("system.dolphin")),
    );
    assert.equal(base.config.dolphinArtwork, undefined);
    assert.equal(expansion.config.dolphinArtwork, "three-planets");
  }
  const g = setup(),
    s = dolphin(g);
  assert.equal(s.template, art.id);
  assert.equal(s.planets.length, 3);
  assert.ok(s.planets.every((p) => !p.home && p.capacity === 1));
  assert.equal(warp(s), true);
  assert.deepEqual(edges(s), []);
  assert.equal(blackHoles(s), 0);
  assert.deepEqual(replayGame(g), g);
});
test("planning and the 12-token stack use the printed sun centre and diameter without truncating tokens", () => {
  const h = harness();
  try {
    let g = setup(),
      s = dolphin(g);
    h.app.setGame(g);
    h.click(tile(s.id));
    const sun = rotatePoint(art.sun.x, art.sun.y, 0),
      radius = art.sun.radiusX * HEX_WIDTH;
    const ghost = h.root.querySelector(".plan-preview > g");
    assert.equal(
      ghost.getAttribute("transform"),
      `translate(${sun.x} ${sun.y}) scale(${radius / 26})`,
    );
    h.click('[data-action="place-chip"]');
    assert.equal(dolphin(h.app.getGame()).tokens.length, 1);
    g = actions();
    s = dolphin(g);
    s.tokens = Array.from({ length: 12 }, (_, i) => i % 3);
    g.turn = 2;
    system(g, g.players[1].home).tokens = [];
    assertInvariants(g);
    h.app.setGame(g);
    const chips = [...h.root.querySelectorAll(`${tile(s.id)} .stack-chip`)];
    assert.equal(chips.length, 12);
    assert.equal(
      chips[0].firstElementChild.getAttribute("transform"),
      `translate(${sun.x} ${sun.y}) scale(${radius / 26})`,
    );
    chips.forEach((chip, i) => {
      const match = chip.firstElementChild
        .getAttribute("transform")
        .match(/translate\(([^ ]+) ([^)]+)\) scale\(([^)]+)\)/);
      point(Number(match[1]), sun.x);
      point(Number(match[3]) * 26, radius);
      point(Number(match[2]), sun.y - Math.min(3, 32 / 11) * i);
      assert.ok(Number(match[2]) - radius > -100);
    });
  } finally {
    h.close();
  }
});
test("Dolphin settlements snap to the three grey sockets and use normal capacity and production rules", () => {
  let g = actions(),
    s = dolphin(g);
  s.ships[0] = 3;
  g.players[0].reserve -= 3;
  const h = harness();
  try {
    h.app.setGame(g);
    h.click(tile(s.id));
    h.click('[data-action="select-action"][data-kind="settle"]');
    for (const p of s.planets)
      h.input(`[data-number="settlement"][data-planet="${p.id}"]`, "1");
    h.click('[data-action="commit-action"]');
    g = h.app.getGame();
    s = dolphin(g);
    assert.ok(
      s.planets.every(
        (p) => p.owners[0] === 1 && settlementSpace(g, p, 0) === 0,
      ),
    );
    assert.equal(production(g, s, 0), 6);
    assert.equal(s.ships[0], 0);
    for (const [i, p] of s.planets.entries()) {
      const rocket = h.root.querySelector(
          `${tile(s.id)} [data-planet="${p.id}"] .settlement-piece`,
        ),
        expected = rotatePoint(
          art.planets[i].settlementSlots[0].x,
          art.planets[i].settlementSlots[0].y,
          0,
        );
      assert.ok(rocket);
      assert.ok(
        rocket
          .getAttribute("transform")
          .startsWith(`translate(${expected.x} ${expected.y})`),
      );
    }
    assertInvariants(g);
    assert.deepEqual(restoreGame(structuredClone(g)), g);
  } finally {
    h.close();
  }
});
test("the printed Dolphin warp is a normal movement route and its ordinary planets remain valid Tech targets", () => {
  let g = actions(),
    s = dolphin(g),
    from = system(g, g.players[0].home);
  from.template = "system.heinlein";
  assert.equal(warp(from), true);
  assert.equal(canMove(g, 0, from, s), true);
  const before = from.ships[0];
  g = applyCommand(g, 0, {
    type: "resolve",
    system: s.id,
    action: "move",
    sources: { [from.id]: 1 },
  });
  assert.equal(dolphin(g).ships[0], 1);
  assert.equal(system(g, from.id).ships[0], before - 1);
  g.phase = "tech";
  g.turn = 0;
  g.pending = { kind: "feature", tech: "tech.planet-killer", optional: false };
  g.context = null;
  g.players[0].reserve--;
  g.players[0].techs.push("tech.planet-killer");
  s = dolphin(g);
  const p = s.planets[1];
  g = applyCommand(g, 0, { type: "feature", system: s.id, planet: p.id });
  const hole = blackHolePositions(dolphin(g)).find(
    (h) => h.x === p.x && h.y === p.y,
  );
  assert.ok(hole);
  assert.equal(dolphin(g).planets[1].blocked, true);
  assertInvariants(g);
});
test("earlier expansion saves keep their original Dolphin layout and exactly replay without changing their map", () => {
  const saved = structuredClone(old),
    restored = restoreGame(saved);
  assert.equal(restored.config.dolphinArtwork, undefined);
  assert.equal(dolphin(restored).template, "system.dolphin");
  assert.deepEqual(restored, old);
  assert.deepEqual(replayGame(restored), restored);
});
