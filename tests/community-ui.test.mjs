import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { mountGameClient } from "../work/compiled/lobby.js";
import { OnlineClient } from "../work/compiled/online/client.js";
import { CommunityControls } from "../work/compiled/community-controls.js";
import { mountAdministration } from "../work/compiled/admin.js";
import { handleCommunityApi } from "../work/compiled/administration.js";
import { sqliteStore } from "../server/sqlite.mjs";
import { harness } from "./ui-harness.mjs";
import { fixture, setup, tech } from "./helpers.mjs";
import {
  FEEDBACK_LINK,
  CONSENT_VERSION,
} from "../work/compiled/community-content.js";

function dom() {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', {
    url: "https://space-force.test/",
  });
  dom.window.scrollTo = () => {};
  return {
    dom,
    root: dom.window.document.querySelector("#root"),
    window: dom.window,
  };
}
async function eventually(check) {
  for (let i = 0; i < 100; i++) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  assert.fail("Expected interface state was not reached");
}
function input(h, selector, value, type = "input") {
  const field = h.root.querySelector(selector);
  assert.ok(field, selector);
  if (field.type === "checkbox") field.checked = value;
  else field.value = value;
  field.dispatchEvent(new h.window.Event(type, { bubbles: true }));
  return field;
}
const submit = (h, selector) =>
  h.root
    .querySelector(selector)
    .dispatchEvent(
      new h.window.Event("submit", { bubbles: true, cancelable: true }),
    );

test("the lobby offers exact mailto feedback and an optional consent form without fetching on entry or expansion", async () => {
  const h = dom(),
    calls = [];
  const client = new OnlineClient(
    h.window.localStorage,
    async (url, init) => {
      calls.push({ url, data: init.body && JSON.parse(init.body) });
      return Response.json(
        String(url).endsWith("/subscriptions")
          ? { ok: true, withdrawalKey: "a".repeat(64) }
          : { ok: true, rooms: [] },
      );
    },
    "https://space-force.test/api",
  );
  const app = mountGameClient(h.root, h.window.localStorage, client);
  try {
    await app.ready;
    assert.equal(calls.length, 0);
    const community = h.root.querySelector(".community-controls");
    assert.ok(
      h.root
        .querySelector(".game-introduction")
        .compareDocumentPosition(community) & 4,
    );
    assert.ok(
      community.compareDocumentPosition(h.root.querySelector(".play-modes")) &
        4,
    );
    assert.equal(
      h.root.querySelector(".lobby-links .feedback-mail").getAttribute("href"),
      FEEDBACK_LINK,
    );
    assert.deepEqual(
      [...h.root.querySelectorAll(".lobby-links > a")].map(
        (link) => link.textContent,
      ),
      ["Privacy", "Feedback", "Download offline ZIP", "Administration"],
    );
    assert.equal(community.querySelector(".feedback-mail"), null);
    assert.equal(
      community.querySelector('[data-community-details="feedback"]'),
      null,
    );
    const details = community.querySelector(
      '[data-community-details="newsletter"]',
    );
    assert.equal(details.open, false);
    details.open = true;
    assert.equal(calls.length, 0);
    const consent = community.querySelector('[data-community-field="consent"]');
    assert.equal(consent.checked, false);
    assert.equal(consent.required, true);
    input(h, '[data-community-field="email"]', "reader@example.test");
    submit(h, '[data-community-form="newsletter"]');
    assert.equal(calls.length, 0, "Unticked consent cannot submit");
    input(h, '[data-community-field="consent"]', true, "change");
    submit(h, '[data-community-form="newsletter"]');
    submit(h, '[data-community-form="newsletter"]');
    await eventually(() => h.root.querySelector(".withdrawal-link"));
    assert.equal(calls.length, 1);
    assert.equal(calls[0].data.consentVersion, CONSENT_VERSION);
    assert.equal(calls[0].data.email, "reader@example.test");
    const link = new URL(h.root.querySelector(".withdrawal-link").href);
    assert.equal(link.pathname, "/unsubscribe/");
    assert.equal(link.search, "");
    assert.match(link.hash, /key=/);
  } finally {
    app.destroy();
    h.dom.window.close();
  }
});

test("nested lobby/game controllers submit each contact form once without changing gameplay", async () => {
  const h = dom(),
    parentCalls = [],
    childCalls = [];
  const parent = new CommunityControls(h.root, async (...args) => {
    parentCalls.push(args);
    return { ok: true };
  });
  const childRoot = h.window.document.createElement("div");
  h.root.append(childRoot);
  const child = new CommunityControls(childRoot, async (...args) => {
    childCalls.push(args);
    return { ok: true };
  });
  childRoot.innerHTML = child.markup("help", "game-reference");
  try {
    input(
      h,
      '[data-community-field="message"]',
      "Here is some helpful feedback",
    );
    submit(h, '[data-community-form="feedback"]');
    await eventually(() =>
      h.root
        .querySelector('[data-community-panel="feedback"] .community-result')
        .textContent.includes("Thank you"),
    );
    assert.equal(parentCalls.length, 0);
    assert.equal(childCalls.length, 1);
    assert.equal(childCalls[0][1].gameRef, "game-reference");
  } finally {
    child.destroy();
    parent.destroy();
    h.window.close();
  }
});

test("Help contains only the requested shortcuts, checkbox, guide/export buttons and contact options in order", () => {
  const h = harness();
  try {
    h.app.setGame(fixture());
    h.click('[data-action="help"]');
    const modal = h.root.querySelector(".help-modal"),
      title = modal.querySelector("h2");
    assert.equal(title.textContent, "One galaxy. Plenty of possibilities.");
    const list = title.nextElementSibling;
    assert.equal(list.tagName, "UL");
    assert.deepEqual(
      [...list.querySelectorAll("li")].map((item) => item.textContent.trim()),
      [
        "S Status Box",
        "B Board",
        "R Reset board view",
        "↑ ↓ ← → Pan board",
        "+ / − Zoom board",
        "T Techs",
        "E Event",
        "A Actions and Supply",
        "P Player aid",
        "? Help",
      ],
    );
    assert.equal(
      list.nextElementSibling.textContent.trim(),
      "Enable keyboard shortcuts",
    );
    const buttons = list.nextElementSibling.nextElementSibling;
    assert.deepEqual(
      [...buttons.querySelectorAll("button")].map((el) => el.textContent),
      ["Show contextual guide", "Export local game"],
    );
    assert.ok(
      buttons.nextElementSibling.classList.contains("community-controls"),
    );
    assert.equal(
      modal.querySelectorAll(":scope > p,:scope > h3,:scope > .eyebrow").length,
      0,
    );
    assert.equal(modal.querySelector(".feedback-mail"), null);
    assert.ok(modal.querySelector('[data-community-details="feedback"]'));
    assert.ok(
      modal.querySelector(
        '[data-community-form="feedback"] button[type="submit"]',
      ),
    );
    assert.ok(modal.querySelector('[data-community-field="consent"]'));
  } finally {
    h.close();
  }
});

test("local Foresight retains its shared-device handover reminder", () => {
  const h = harness();
  try {
    const g = setup(2, 7, {
      events: "full",
      techPreset: "random",
      scenario: "standard",
      eventBatch: "standard",
    });
    tech(g, 0, "foresight");
    h.app.setGame(g);
    h.click('[data-action="show-peek"]');
    assert.match(
      h.root.querySelector(".foresight-inline").textContent,
      /Hide it before passing the device/,
    );
  } finally {
    h.close();
  }
});

test("Help traps keyboard focus among visible controls and skips closed contact fields and the honeypot", () => {
  const h = harness();
  try {
    h.app.setGame(fixture());
    h.click('[data-action="help"]');
    const summary = h.root.querySelector(
      '[data-community-details="newsletter"] > summary',
    );
    summary.focus();
    h.key('[data-community-details="newsletter"] > summary', "Tab");
    assert.equal(
      h.window.document.activeElement.dataset.action,
      "close-overlay",
    );
    h.key('[data-action="close-overlay"]', "Tab", { shiftKey: true });
    assert.equal(h.window.document.activeElement, summary);
    h.root.querySelector('[data-community-details="newsletter"]').open = true;
    const submit = h.root.querySelector(
      '[data-community-form="newsletter"] button',
    );
    submit.focus();
    h.key('[data-community-form="newsletter"] button', "Tab");
    assert.equal(
      h.window.document.activeElement.dataset.action,
      "close-overlay",
    );
    assert.notEqual(h.window.document.activeElement.name, "website");
  } finally {
    h.close();
  }
});

test("admin sign-in is top-level and an unauthenticated page never loads private lists", async () => {
  const h = dom(),
    calls = [];
  const app = mountAdministration(h.root, async (path) => {
    calls.push(path);
    return Response.json({ error: "Sign in with ChatGPT" }, { status: 401 });
  });
  try {
    await app.ready;
    assert.deepEqual(calls, ["/api/admin/session"]);
    const link = h.root.querySelector('a[href^="/signin-with-chatgpt"]');
    assert.equal(link.target, "_top");
    assert.equal(h.root.querySelector("table"), null);
  } finally {
    app.destroy();
    h.window.close();
  }
});

test("the admin interface manages real private feedback and renders hostile input as text", async () => {
  const h = dom(),
    db = sqliteStore();
  h.window.confirm = () => true;
  const config = {
    trustedSitesIdentity: true,
    ownerEmail: "owner@example.test",
    communitySecret: "s".repeat(40),
  };
  const publicRequest = new Request("https://space-force.test/api/feedback", {
    method: "POST",
    headers: {
      origin: "https://space-force.test",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      message: "<img src=x onerror=alert(1)> feedback",
      category: "bug",
    }),
  });
  await handleCommunityApi(publicRequest, () => db.store, config);
  const calls = [];
  const fetcher = async (path, init) => {
    calls.push(path);
    return handleCommunityApi(
      new Request("https://space-force.test" + path, {
        ...init,
        headers: {
          ...init.headers,
          origin: "https://space-force.test",
          "oai-authenticated-user-id": "owner",
          "oai-authenticated-user-email": "owner@example.test",
        },
      }),
      () => db.store,
      config,
    );
  };
  const app = mountAdministration(h.root, fetcher);
  try {
    await app.ready;
    h.root.querySelector('[data-admin-tab="feedback"]').click();
    await eventually(() => h.root.querySelector(".feedback-edit"));
    input(h, '#admin-filters [name="status"]', "all", "change");
    submit(h, "#admin-filters");
    await eventually(() => !h.root.querySelector('[aria-busy="true"]'));
    assert.equal(h.root.querySelector("img[onerror]"), null);
    assert.match(h.root.textContent, /<img src=x/);
    input(h, '.feedback-edit [name="notes"]', "Investigation note");
    input(h, '.feedback-edit [name="status"]', "reviewing", "change");
    submit(h, ".feedback-edit");
    await eventually(
      async () =>
        (await db.store.db.query("SELECT notes,status FROM sf_feedback"))
          .results[0].status === "reviewing",
    );
    assert.equal(
      (await db.store.db.query("SELECT notes FROM sf_feedback")).results[0]
        .notes,
      "Investigation note",
    );
    await eventually(
      () =>
        !h.root.querySelector('[aria-busy="true"]') &&
        h.root.querySelector('[data-admin-action="delete-feedback"]'),
    );
    h.root.querySelector('[data-admin-action="delete-feedback"]').click();
    await eventually(
      async () =>
        (await db.store.db.query("SELECT id FROM sf_feedback")).results
          .length === 0,
    );
    assert.ok(calls.includes("/api/admin/games?offset=0"));
  } finally {
    app.destroy();
    h.window.close();
    db.close();
  }
});

test("CSV download combines all bounded pages and exports only one header", async () => {
  const h = dom(),
    calls = [],
    blobs = [];
  h.window.HTMLAnchorElement.prototype.click = function () {};
  const originalCreate = URL.createObjectURL;
  URL.createObjectURL = (blob) => {
    blobs.push(blob);
    return "blob:admin-export";
  };
  const app = mountAdministration(h.root, async (path) => {
    calls.push(path);
    if (path.endsWith("session"))
      return Response.json({ signedIn: true, method: "chatgpt" });
    if (path.includes(".csv"))
      return path.endsWith("offset=0")
        ? new Response('\uFEFF"Email"\r\n"one@example.test"\r\n', {
            headers: { "x-next-offset": "1000" },
          })
        : new Response('\uFEFF"Email"\r\n"two@example.test"\r\n');
    return Response.json({ items: [], more: false });
  });
  try {
    await app.ready;
    h.root.querySelector('[data-admin-tab="subscribers"]').click();
    await eventually(() => !h.root.querySelector('[aria-busy="true"]'));
    h.root.querySelector('[data-admin-action="export"]').click();
    await eventually(() => blobs.length === 1);
    const result = await blobs[0].text();
    assert.equal(new Uint8Array(await blobs[0].arrayBuffer())[0], 0xef);
    assert.equal(result.match(/"Email"/g).length, 1);
    assert.match(result, /one@example.test/);
    assert.match(result, /two@example.test/);
    assert.ok(calls.some((path) => path.endsWith("offset=1000")));
  } finally {
    URL.createObjectURL = originalCreate;
    app.destroy();
    h.window.close();
  }
});
