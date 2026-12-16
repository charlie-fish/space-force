// Compare actual rendered output and stack queries with a prior compiled UI.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { JSDOM } from "jsdom";
import { mountApp } from "../work/compiled/ui.js";
import * as geometry from "../work/compiled/geometry.js";
import { setup, step, botCommand } from "../tests/helpers.mjs";

if (!process.argv[2] || !process.argv[3])
  throw Error("Supply the baseline compiled UI and geometry modules, then an optional output JSON path.");
const baselinePath = resolve(process.argv[2]);
const baseline = await import(pathToFileURL(baselinePath).href);
const oldGeometry = await import(pathToFileURL(resolve(process.argv[3])).href);
const hash = text => createHash("sha256").update(text).digest("hex");
const cases = [];
for (let count = 2; count <= 7; count++) {
  let game = setup(count, 41, { techPreset:"family", scenario:"standard", events:"full" });
  while (game.phase === "plan") game = step(game, botCommand(game));
  cases.push(game);
}

function render(mount, original) {
  const dom = new JSDOM('<!doctype html><div id="app"></div>', { url:"https://space-force.test/" });
  dom.window.scrollTo = () => {};
  const root = dom.window.document.querySelector("#app");
  const app = mount(root, dom.window.localStorage, { community:false });
  const game = structuredClone(original);
  let reads = 0;
  for (const system of game.systems) {
    const tokens = system.tokens;
    system.tokens = new Proxy(tokens, {
      get(target, property, receiver) {
        if (property === String(target.length - 1)) reads++;
        if (property === "at") return index => {
          if (index === -1) reads++;
          return target.at(index);
        };
        return Reflect.get(target, property, receiver);
      },
    });
  }
  try {
    app.setGame(game);
    const boardTopReads = reads;
    const snapshots = { board:hash(root.innerHTML) };
    for (const view of ["actions", "techs", "event", "player_aid", "board"]) {
      root.querySelector(`[data-view="${view}"]`).dispatchEvent(new dom.window.MouseEvent("click", { bubbles:true }));
      snapshots[view] = hash(root.innerHTML);
    }
    return { boardTopReads, snapshots };
  } finally { app.destroy(); dom.window.close(); }
}

const samples = cases.map(game => {
  const before = render(baseline.mountApp, game), after = render(mountApp, game);
  assert.deepEqual(after.snapshots, before.snapshots, "Rendered views must remain exactly identical");
  assert.ok(after.boardTopReads < before.boardTopReads);
  return { players:game.players.length, systems:game.systems.length,
    baselineStackTopReads:before.boardTopReads, currentStackTopReads:after.boardTopReads,
    reductionPct:100*(1-after.boardTopReads/before.boardTopReads), viewSHA256:after.snapshots };
});
let coordinates = 0;
for (const rotation of [-1,0,1,2,3,4,5,6,12,.5])
  for (let x = .05; x < 1; x += .09)
    for (let y = .05; y < 1; y += .09) {
      assert.deepEqual(geometry.rotatePoint(x,y,rotation), oldGeometry.rotatePoint(x,y,rotation));
      coordinates++;
    }
function trigCalls(module) {
  const original = { sin:Math.sin, cos:Math.cos };
  let calls = 0;
  for (const name of ["sin","cos"]) Math[name] = value => { calls++; return original[name](value); };
  try { module.rotatePoint(.3,.7,2); return calls; }
  finally { Object.assign(Math,original); }
}
const report = { description:"Local JSDOM regression/operation-count benchmark; this is not a phone frame-rate measurement.",
  exactRenderedViewsPreserved:true, exactCoordinatesPreserved:coordinates, samples,
  trigCallsPerPoint:{ baseline:trigCalls(oldGeometry), current:trigCalls(geometry) },
  baselineUI:hash(readFileSync(baselinePath)), currentUI:hash(readFileSync("work/compiled/ui.js")) };
assert.equal(report.trigCallsPerPoint.current, report.trigCallsPerPoint.baseline / 2);
if (process.argv[4]) writeFileSync(process.argv[4], JSON.stringify(report,null,2)+"\n");
console.log(JSON.stringify(report,null,2));
