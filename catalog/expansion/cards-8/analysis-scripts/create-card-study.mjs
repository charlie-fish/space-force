import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { studySources } from "./lib/tribe-study.mjs";
import { lionRotationForStart } from "../work/compiled/lion-rotation.js";
import { RELEASE_VERSION } from "../work/compiled/version.js";
import { ULTRON_VERSION } from "../work/compiled/computer-ultron.js";

const revision = Number(process.argv[2] ?? 8);
assert.ok([2, 3, 4, 5, 6, 7, 8].includes(revision), "Choose card revision 2 through 8");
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
        : revision === 4
          ? "3ab4f4d5a76b762d8753d37fe18408cabeaf618c"
          : revision === 5
            ? "3d76d8370d3c56f9dd3cf6dc6f7655286dd22659"
            : revision === 6
              ? "df89bf91d06ce0f0ad2baa6e4a22969bbde870bf"
              : revision === 7
                ? "4ee4dfcfa9b60ae52c860ee51e39272b2a30b9df"
                : "a7e7a776699ad9ffb53b5a6c08a9e467aa897802",
  description:
    revision === 8
      ? "Matched rerun of all 1,440 expansion.12 deals, seats, seeds, action modes and Lions rotations. Restore Elephants Migration opt-out alongside the additional full Migration: a paid ignore keeps only their Settlements fixed while the selector still redistributes the other Settlements. Wealthy remains six Credits. All other cards and all Ultron decisions, weights, search, HAL, Skynet and information guards are unchanged apart from the policy label. The existing Ultron policy does not choose Migration immunity; verify every game retains exactly the same commands and final state after removing engine/content identities. This tests regression under that policy, not the unused opt-out's strategic strength. Same random normal homes, random Techs and full Events; all cases predeclared."
      : revision === 7
      ? "Matched rerun of all 1,440 expansion.11 deals, seats, seeds, action modes and Lions rotations. Wealthy requires at least 6 Credits. Elephants may spend a slot to resolve one additional complete Migration, choosing their own two face-up systems and redistributing all players' Settlements; this is extra even when they selected the Event, and Migration no longer offers personal Settlement immunity. Ultron can opt into this corrected power, with no other strategy weights, search, HAL, Skynet or information guards changed. All other cards retain expansion.11 rules. Same random normal homes, random Techs and full Events; every case predeclared, with no outcome-based selection."
      : revision === 6
      ? "Matched rerun of all 1,440 expansion.10 deals, seats, seeds, action modes and Lions rotations. Economical is at most 8 Ships and Sprawling at least 8 Ships for every player count. All other cards retain expansion.10 rules, including four-per-three Fertile. Existing Ultron forecasts and surplus-Ship choices read the Economical rule target; Sprawling already reads its target. No other weights, search, powers, HAL, Skynet or information guards change. Same random normal homes, random Techs and full Events; every case predeclared, with no outcome-based selection."
      : revision === 5
      ? "Matched rerun of all 1,440 expansion.8 deals, seats, seeds, action modes and Lions rotations. Only Fertile changes to 4 Settlements in each of 3 systems. All other cards retain expansion.8/9 rules. Adapt only the existing Ultron Fertile thresholds in partial progress, settlement preference and Famine protection; keep all heuristic weights, search, Lions cap, HAL, Skynet and hidden-information guards fixed. Same random normal homes, random Techs and full Events. All cases predeclared, with no outcome-based selection. Expansion.9 restored the earlier Fertile rule but had no balance sweep."
      : revision === 4
      ? "Matched rerun of all 1,440 expansion.7 deals, seats, seeds, action modes and Lions rotations. Only Fertile (3 Settlements in each of 3 systems), Threatening (3 Ships) and Dolphins (three size-one planets) change. Restore the approved three-planet Dolphin art/geometry; keep all existing Ultron heuristics and the Lions cap. Fertile progress reads the rule threshold rather than a fixed four-system value. Same random normal homes, random Techs and full Events. All cases predeclared; no outcome-based selection. Combined three-card comparison, not isolated causal effects."
      : revision === 3
        ? "Matched rerun of all 1,440 expansion.6 deals, seats, seeds, action modes and Lions rotations. Only Bright (24 at 2–3 players), Threatening (4 Ships) and Lions (3 markers for every Tech) change. Retain the existing Ultron decision policy and Lions diversity cap. Same random normal homes, random Techs and full Events. All cases predeclared; no outcome-based selection. Combined three-card comparison, not an isolated causal test of any single card."
        : "Matched rerun of all 1,440 archived Ultron-2 deals, seats, seeds and action modes. Revised designer cards; updated public Objective thresholds; capped Lions Tech rotation preassigned per count. Same random normal homes, random Techs and full Events. Combined changes, not an isolated causal test of any single card. All cases predeclared; no outcome-based selection.",
  sourceHashes: studySources,
  ...(revision >= 5
    ? {
        analysisPlan: {
          rankings: "Mean signed relative win-share difference from 1/player-count across six equally weighted player counts; split tied victories equally.",
          balance: "Mean absolute relative win-share difference from 1/player-count, weighting every card and player count equally; lower is closer to equal.",
          overall: "Equal-weight mean of Objective and Animal Power balance measures; report both components separately.",
          tribes: "Also report the same absolute relative measure over all 144 Tribe combinations; sparse 5–8 appearances per cell make this secondary and noisy.",
          historical: "Compare all completed 1,440-game cohorts through this study. Expansion.9 had no balance sweep.",
          controls: revision === 8
            ? "Every game must retain exactly the same commands and final state as cards-7, apart from engine/content identifiers, because the unchanged Ultron policy never chooses Migration opt-out. Focused human-control tests cover opt-out separately; no extra statistical independence is claimed."
            : revision === 7
            ? "Every game without the Wealthy Objective or Elephants Animal must retain exactly the same commands and final state as cards-6, apart from engine/content version identifiers."
            : revision === 6
            ? "Every game without Economical or Sprawling must retain exactly the same commands and final state as cards-5, apart from engine/content version identifiers."
            : "Every game without Fertile must retain exactly the same commands and final state as cards-4, apart from engine/content version identifiers.",
        },
      }
    : {}),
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
