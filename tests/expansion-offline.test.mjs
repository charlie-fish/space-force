import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { createGame } from "./helpers.mjs";
import { RELEASE_VERSION } from "../work/compiled/version.js";
import {
  expansionStorage,
  EXPANSION_NAMESPACE,
  mountOfflineExpansion,
} from "../work/compiled/expansion-offline.js";

function memory() {
  const values = new Map();
  return {
    values,
    getItem: (k) => values.get(k) ?? null,
    setItem: (k, v) => values.set(k, v),
    removeItem: (k) => values.delete(k),
  };
}
function browser(storage) {
  const dom = new JSDOM('<div id="app"></div>', {
    url: "https://offline-expansion.test/",
  });
  dom.window.scrollTo = () => {};
  const root = dom.window.document.querySelector("#app");
  const app = mountOfflineExpansion(root, storage);
  return {
    dom,
    root,
    app,
    click(selector) {
      const el = root.querySelector(selector);
      assert.ok(el, selector);
      el.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
    },
    input(selector, value, event = "change") {
      const el = root.querySelector(selector);
      assert.ok(el, selector);
      el.value = value;
      el.dispatchEvent(new dom.window.Event(event, { bubbles: true }));
    },
    start() {
      root
        .querySelector("#setup-form")
        .dispatchEvent(
          new dom.window.Event("submit", { bubbles: true, cancelable: true }),
        );
    },
    close() {
      app.destroy();
      dom.window.close();
    },
  };
}
test("offline expansion storage never reads, overwrites or deletes the base namespace", () => {
  const s = memory();
  s.setItem("save", "base game");
  const e = expansionStorage(s);
  assert.equal(e.getItem("save"), null);
  e.setItem("save", "expansion game");
  assert.equal(s.getItem("save"), "base game");
  assert.equal(s.getItem(EXPANSION_NAMESPACE + "save"), "expansion game");
  e.removeItem("save");
  assert.equal(s.getItem("save"), "base game");
  assert.equal(expansionStorage(), undefined);
});
test("the offline launcher starts and resumes mixed local seats without requests, community forms or base-save changes", () => {
  const s = memory(),
    base = JSON.stringify(createGame(2, 19));
  s.setItem("space-force.local-family.v1", base);
  s.setItem("space-force.online.seats.v1", "base protected seats");
  const originalFetch = globalThis.fetch;
  let requests = 0,
    h;
  globalThis.fetch = async () => {
    requests++;
    throw Error("Offline launcher made a request");
  };
  try {
    h = browser(s);
    assert.match(
      h.root.querySelector('[role="note"]').textContent,
      /Offline expansion.*Base game v3\.0\.0/,
    );
    assert.equal(h.root.querySelector('[data-action="resume"]'), null);
    assert.equal(h.root.querySelector(".play-modes"), null);
    h.click('[data-action="count"][data-count="3"]');
    h.input('[data-controller="1"]', "computer");
    h.input('[data-controller="2"]', "harder");
    h.start();
    const g = h.app.getGame();
    assert.deepEqual(g.config.computerPlayers, [1, 2]);
    assert.deepEqual(g.config.harderComputerPlayers, [2]);
    assert.ok(s.getItem(EXPANSION_NAMESPACE + "space-force.local-family.v1"));
    h.click('[data-action="help"]');
    assert.equal(h.root.querySelector(".community-controls"), null);
    assert.equal(h.root.querySelector("[data-lobby-action]"), null);
    h.close();
    h = browser(s);
    h.click('[data-action="resume"]');
    assert.deepEqual(h.app.getGame(), g);
    assert.equal(s.getItem("space-force.local-family.v1"), base);
    assert.equal(
      s.getItem("space-force.online.seats.v1"),
      "base protected seats",
    );
    assert.equal(requests, 0);
  } finally {
    h?.close();
    globalThis.fetch = originalFetch;
  }
});
test("offline expansion works without storage and exports a separately labelled base-game record", async () => {
  const h = browser({
    getItem() {
      throw Error("Blocked");
    },
    setItem() {
      throw Error("Blocked");
    },
    removeItem() {
      throw Error("Blocked");
    },
  });
  const original = URL.createObjectURL;
  let blob, filename;
  URL.createObjectURL = (value) => {
    blob = value;
    return "blob:offline-test";
  };
  h.dom.window.HTMLAnchorElement.prototype.click = function () {
    filename = this.download;
  };
  try {
    h.start();
    h.click('[data-action="export"]');
    const record = JSON.parse(await blob.text());
    assert.match(filename, /^space-force-expansion-/);
    assert.equal(record.edition, "offline-expansion");
    assert.equal(record.baseline, "3.0.0");
    assert.ok(record.application.endsWith(RELEASE_VERSION));
    assert.equal(record.game.engine, "1.5.0");
    assert.equal(record.game.schema, 11);
    assert.equal(record.game.content, "opponent-homes-event-choices-9");
  } finally {
    URL.createObjectURL = original;
    h.close();
  }
});
