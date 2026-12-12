import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { WinnerCelebration } from "../work/compiled/celebration.js";
import { harness } from "./ui-harness.mjs";
import { createGame, applyCommand, botCommand } from "./helpers.mjs";

function scene() {
  const dom = new JSDOM(
    '<div id="app"><section id="expedition-results"><h1>Winner</h1></section></div>',
    { pretendToBeVisual: true },
  );
  const root = dom.window.document.querySelector("#app");
  const effect = new WinnerCelebration(root);
  return {
    dom,
    effect,
    doc: dom.window.document,
    close() {
      effect.destroy();
      dom.window.close();
    },
  };
}
test("winner bursts use only winner colours, run once per result and clean up", () => {
  const h = scene();
  try {
    let cleanup;
    h.dom.window.setTimeout = (fn) => {
      cleanup = fn;
      return 1;
    };
    h.effect.show("game-1", ["red", "blue"]);
    const burst = h.doc.querySelector(".winner-confetti");
    assert.equal(burst.getAttribute("aria-hidden"), "true");
    assert.ok(burst.children.length > 10 && burst.children.length <= 60);
    assert.deepEqual(
      new Set([...burst.children].map((p) => p.style.backgroundColor)),
      new Set(["red", "blue"]),
    );
    h.effect.show("game-1", ["red", "blue"]);
    assert.equal(h.doc.querySelectorAll(".winner-confetti").length, 1);
    assert.equal(h.doc.querySelector(".winner-confetti"), burst);
    cleanup();
    assert.equal(h.doc.querySelector(".winner-confetti"), null);
    h.effect.show("game-1", ["red"]);
    assert.equal(h.doc.querySelector(".winner-confetti"), null);
    h.effect.show("game-2", ["green"]);
    assert.ok(h.doc.querySelector(".winner-confetti"));
    h.effect.reset();
    assert.equal(h.doc.querySelector(".winner-confetti"), null);
  } finally {
    h.close();
  }
});
test("reduced motion suppresses confetti", () => {
  const h = scene();
  try {
    h.dom.window.matchMedia = () => ({ matches: true });
    h.effect.show("winner", ["red"]);
    assert.equal(h.doc.querySelector(".winner-confetti"), null);
  } finally {
    h.close();
  }
});
test("a hidden result waits for viewing, and leaving or destroying it removes the burst", () => {
  const h = scene();
  try {
    let visibility = "hidden";
    Object.defineProperty(h.doc, "visibilityState", { get: () => visibility });
    h.effect.show("winner", ["red"]);
    assert.equal(h.doc.querySelector(".winner-confetti"), null);
    visibility = "visible";
    h.doc.dispatchEvent(new h.dom.window.Event("visibilitychange"));
    assert.ok(h.doc.querySelector(".winner-confetti"));
    visibility = "hidden";
    h.doc.dispatchEvent(new h.dom.window.Event("visibilitychange"));
    assert.equal(h.doc.querySelector(".winner-confetti"), null);
    visibility = "visible";
    h.doc.dispatchEvent(new h.dom.window.Event("visibilitychange"));
    assert.equal(h.doc.querySelector(".winner-confetti"), null);
    h.effect.show("another-winner", ["blue"]);
    assert.ok(h.doc.querySelector(".winner-confetti"));
    h.effect.destroy();
    assert.equal(h.doc.querySelector(".winner-confetti"), null);
  } finally {
    h.close();
  }
});
test("viewing real completed results celebrates the winners without restarting on view changes or refreshes", () => {
  const h = harness();
  try {
    Object.defineProperty(h.window.document, "visibilityState", {
      value: "visible",
      configurable: true,
    });
    let g = createGame(2, 3);
    for (let i = 0; i < 1500 && g.phase !== "finished"; i++)
      g = applyCommand(g, g.turn, botCommand(g));
    assert.equal(g.phase, "finished");
    h.app.setGame(g);
    const burst = h.window.document.querySelector(".winner-confetti");
    assert.ok(burst);
    assert.ok(h.root.querySelector("#expedition-results"));
    h.click('[data-view="techs"]');
    assert.equal(h.window.document.querySelector(".winner-confetti"), burst);
    h.app.setGame(structuredClone(g));
    assert.equal(h.window.document.querySelector(".winner-confetti"), burst);
    h.app.destroy();
    assert.equal(burst.isConnected, false);
  } finally {
    h.close();
  }
});
