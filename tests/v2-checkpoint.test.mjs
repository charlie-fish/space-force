import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import checkpoint from "./fixtures/v1.4-major-checkpoint.json" with { type: "json" };
import { createGame, replayGame } from "../work/compiled/engine.js";
import { restoreGame } from "../work/compiled/persistence.js";
import { publicRequestGuard } from "../work/compiled/static-http.js";
import { LEGACY_BASE_ENGINE, LEGACY_BASE_CONTENT } from "../work/compiled/version.js";

for (const record of checkpoint.records) {
  test(`v2 preserves the captured v1.4 ${record.count}-player ${record.config.actionMode} game exactly`, () => {
    let game = createGame(record.count, record.seed, [], record.config);
    delete game.config.techNames;
    game.engine = LEGACY_BASE_ENGINE;
    game.content = LEGACY_BASE_CONTENT;
    game = replayGame(game);
    assert.equal(
      createHash("sha256").update(JSON.stringify(game)).digest("hex"),
      record.sha256,
    );
    assert.deepEqual(restoreGame(JSON.parse(JSON.stringify(game))), game);
  });
}
for (const name of ["auction", "locked"]) {
  test(`v2 resumes the real v1.4 ${name} checkpoint without changing private choices or committed state`, () => {
    const before = structuredClone(checkpoint[name]);
    const restored = restoreGame(before);
    assert.deepEqual(restored, checkpoint[name]);
    assert.deepEqual(replayGame(restored), restored);
    assert.deepEqual(before, checkpoint[name]);
  });
}

test("the canonical domain preserves document paths and queries without redirecting running apex API clients", () => {
  for (const path of [
    "/",
    "/index.html",
    "/admin",
    "/admin/",
    "/privacy/",
    "/unsubscribe/?source=saved",
  ]) {
    const response = publicRequestGuard(
      new Request("https://spaceforce.digital" + path),
    );
    assert.equal(response.status, 308);
    const target = new URL(response.headers.get("location"));
    assert.equal(target.hostname, "www.spaceforce.digital");
    assert.equal(target.protocol, "https:");
    assert.equal(
      target.search,
      new URL("https://spaceforce.digital" + path).search,
    );
    assert.equal(
      target.pathname,
      path === "/admin" ? "/admin/" : path.split("?")[0],
    );
  }
  for (const path of [
    "/api/health",
    "/api/rooms",
    "/api/admin/session",
    "/art/cover.webp",
    "/assets/game.js",
    "/callback",
  ]) {
    assert.equal(
      publicRequestGuard(new Request("https://spaceforce.digital" + path)),
      null,
      path,
    );
  }
  assert.equal(
    publicRequestGuard(new Request("https://www.spaceforce.digital/")),
    null,
  );
  assert.equal(
    publicRequestGuard(
      new Request("https://spaceforce.digital/api/rooms", { method: "POST" }),
    ),
    null,
  );
});
