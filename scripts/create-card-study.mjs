import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { studySources } from "./lib/tribe-study.mjs";
import { lionRotationForStart } from "../work/compiled/lion-rotation.js";

const path = "catalog/expansion/ultron-2/manifest.json.gz";
const baseline = readFileSync(path);
const previous = JSON.parse(gunzipSync(baseline));
const starts = new Map();
const cases = previous.cases.map((c) => {
  if (!c.deal.some((t) => t.animal === "lions")) return c;
  const n = starts.get(c.count) ?? 0;
  starts.set(c.count, n + 1);
  return { ...c, lionRotation: lionRotationForStart(n) };
});
const specification = {
  ...previous,
  study_id: "cards-2",
  application: "3.0.0-expansion.6",
  strategy: "ultron-2-cards-2",
  previous_manifest_sha256: createHash("sha256").update(baseline).digest("hex"),
  previous_source_commit: "373dac966c6b72030063198571935fe2d50b47be",
  description:
    "Matched rerun of all 1,440 archived Ultron-2 deals, seats, seeds and action modes. Revised designer cards; updated public Objective thresholds; capped Lions Tech rotation preassigned per count. Same random normal homes, random Techs and full Events. Combined changes, not an isolated causal test of any single card. All cases predeclared; no outcome-based selection.",
  sourceHashes: studySources,
  cases,
};
writeFileSync(
  "catalog/expansion/cards-2-manifest.json.gz",
  gzipSync(JSON.stringify(specification), { level: 9 }),
);
console.log(
  JSON.stringify({
    cases: cases.length,
    lion_starts_by_player_count: Object.fromEntries(starts),
  }),
);
