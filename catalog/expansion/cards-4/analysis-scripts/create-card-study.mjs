import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { studySources } from "./lib/tribe-study.mjs";
import { lionRotationForStart } from "../work/compiled/lion-rotation.js";
import { RELEASE_VERSION } from "../work/compiled/version.js";
import { ULTRON_VERSION } from "../work/compiled/computer-ultron.js";

const revision = Number(process.argv[2] ?? 4);
assert.ok([2, 3, 4].includes(revision), "Choose card revision 2, 3 or 4");
const previousStudy = revision === 2 ? "ultron-2" : `cards-${revision - 1}`;
const baseline = readFileSync(
  `catalog/expansion/${previousStudy}/manifest.json.gz`,
);
const previous = JSON.parse(gunzipSync(baseline));
const starts = new Map();
const cases = previous.cases.map((c) => {
  if (!c.deal.some((t) => t.animal === "lions")) return c;
  const n = starts.get(c.count) ?? 0;
  starts.set(c.count, n + 1);
  // Revision 3 retains every existing Lions choice rotation exactly.
  return revision >= 3 ? c : { ...c, lionRotation: lionRotationForStart(n) };
});
const specification = {
  ...previous,
  study_id: `cards-${revision}`,
  previous_study: previousStudy,
  application: RELEASE_VERSION,
  strategy: ULTRON_VERSION,
  previous_manifest_sha256: createHash("sha256").update(baseline).digest("hex"),
  previous_source_commit:
    revision === 2
      ? "373dac966c6b72030063198571935fe2d50b47be"
      : revision === 3
        ? "c5743b5f621892829782fd5603bc127931996d57"
        : "3ab4f4d5a76b762d8753d37fe18408cabeaf618c",
  description:
    revision === 4
      ? "Matched rerun of all 1,440 expansion.7 deals, seats, seeds, action modes and Lions rotations. Only Fertile (3 Settlements in each of 3 systems), Threatening (3 Ships) and Dolphins (three size-one planets) change. Restore the approved three-planet Dolphin art/geometry; keep all existing Ultron heuristics and the Lions cap. Fertile progress reads the rule threshold rather than a fixed four-system value. Same random normal homes, random Techs and full Events. All cases predeclared; no outcome-based selection. Combined three-card comparison, not isolated causal effects."
      : revision === 3
        ? "Matched rerun of all 1,440 expansion.6 deals, seats, seeds, action modes and Lions rotations. Only Bright (24 at 2–3 players), Threatening (4 Ships) and Lions (3 markers for every Tech) change. Retain the existing Ultron decision policy and Lions diversity cap. Same random normal homes, random Techs and full Events. All cases predeclared; no outcome-based selection. Combined three-card comparison, not an isolated causal test of any single card."
        : "Matched rerun of all 1,440 archived Ultron-2 deals, seats, seeds and action modes. Revised designer cards; updated public Objective thresholds; capped Lions Tech rotation preassigned per count. Same random normal homes, random Techs and full Events. Combined changes, not an isolated causal test of any single card. All cases predeclared; no outcome-based selection.",
  sourceHashes: studySources,
  cases,
};
writeFileSync(
  `catalog/expansion/cards-${revision}-manifest.json.gz`,
  gzipSync(JSON.stringify(specification), { level: 9 }),
);
console.log(
  JSON.stringify({
    revision,
    cases: cases.length,
    lion_starts_by_player_count: Object.fromEntries(starts),
  }),
);
