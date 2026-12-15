import assert from "node:assert/strict";
import {
  cpSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { resolve } from "node:path";

const releaseVersion = JSON.parse(readFileSync("package.json", "utf8")).version;

// Keep the regular, cacheable HTTP build intact. This second copy inlines its
// module and CSS so a desktop playtester can also try opening index.html locally.
const output = resolve("work/portable");
rmSync(output, { recursive: true, force: true });
mkdirSync(output, { recursive: true });
cpSync("dist/art", resolve(output, "art"), { recursive: true });
let html = readFileSync("dist/index.html", "utf8");
const script = /<script type="module" crossorigin src="([^"]+)"><\/script>/;
const style = /<link rel="stylesheet" crossorigin href="([^"]+)">/;
const scriptFile = html.match(script)?.[1],
  styleFile = html.match(style)?.[1];
assert.ok(
  scriptFile && styleFile,
  "Expected one bundled module and stylesheet.",
);
const code = readFileSync(resolve("dist", scriptFile), "utf8").replace(
  /<\/script/gi,
  "<\\/script",
);
const css = readFileSync(resolve("dist", styleFile), "utf8").replace(
  /<\/style/gi,
  "<\\/style",
);
html = html.replace(script, () => `<script type="module">${code}</script>`);
html = html.replace(style, () => `<style>${css}</style>`);
writeFileSync(resolve(output, "index.html"), html);
writeFileSync(
  resolve(output, "START-HERE.txt"),
  `Space Force local prototype ${releaseVersion}\n\nExtract the entire ZIP, keeping the art folder next to index.html.\nTry opening index.html in a desktop browser. Two to seven player seats share this device. Select Human, Computer (HAL), Computer (Skynet) or Computer (Ultron) beneath each name; keep at least one Human seat. Choose Base game or Expansion below Events. New expansion games use seven-Credit Wealthy and the approved Objectives/Power Animals; existing saves retain their rules.\nOn iPhone, Files is a document preview and cannot run the game reliably. Open an HTTP(S) address in Safari instead. Phone testing instructions:\nhttps://github.com/charlie-fish/space-force/blob/main/docs/PHONE_TESTING.md\n\nIf your desktop browser blocks local files, use the repository's HTTP instructions instead:\nhttps://github.com/charlie-fish/space-force/blob/main/README.md\n\nChoose Normal (random home systems) or Symmetrical (mirrored home systems). Symmetrical homes are assigned randomly before PLAN; six-player centres stay Asimov, and seven-player games keep Adams as a home. Normal turns, all 30 Techs, all 30 Events and sealed bidding. Choose Random Techs or a rulebook preset, and Random Events or No Events (simple version). Two/three players draw ten cards for six rounds; four to seven draw eight for five rounds. Online rooms require the service described in the repository README. This portable/static copy runs local pass-and-play. Native Apple and Android apps remain a later milestone. Computer opponent guide:\nhttps://github.com/charlie-fish/space-force/blob/main/docs/COMPUTER_PLAYERS.md\nPlaytest guide:\nhttps://github.com/charlie-fish/space-force/blob/main/docs/PLAYTEST_CHANGES_2.0.md\nGame state stays on the device. Use Game record to export a match.\nBrowser/device visual checks remain pending; this portable copy has build checks only.\n`,
);
assert.ok(
  !html.includes('src="./assets/'),
  "Portable copy must not fetch a separate script.",
);
console.log("Portable playtest copy: work/portable/index.html");
