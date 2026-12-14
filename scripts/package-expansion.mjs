import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { createHash } from "node:crypto";

const version = JSON.parse(readFileSync("package.json", "utf8")).version;
if (!version.includes("-expansion."))
  throw Error(
    "Use the offline expansion branch to package expansion playtests.",
  );
execFileSync(
  process.platform === "win32" ? "npm.cmd" : "npm",
  ["run", "package"],
  { stdio: "inherit", shell: process.platform === "win32" },
);
const html = readFileSync("work/portable/index.html", "utf8");
if (
  !html.includes("connect-src 'none'; form-action 'none'") ||
  !html.includes("Offline expansion playtest")
)
  throw Error("The offline launcher/policy is missing.");
const baseline = JSON.parse(
  readFileSync("catalog/expansion-baseline.json", "utf8"),
);
writeFileSync(
  "work/portable/EXPANSION-BUILD.json",
  JSON.stringify(
    {
      version,
      baseline,
      edition: "offline-expansion",
      expansionRulesImplemented: true,
      commit: execFileSync("git", ["rev-parse", "HEAD"], {
        encoding: "utf8",
      }).trim(),
      dirty: Boolean(
        execFileSync("git", ["status", "--porcelain"], {
          encoding: "utf8",
        }).trim(),
      ),
    },
    null,
    2,
  ) + "\n",
);
writeFileSync(
  "work/portable/START-HERE.txt",
  `Space Force offline expansion workspace ${version}\n\nBased on ${baseline.tag}. Objectives and all twelve Power Animals are implemented for offline playtesting. Choose Base game or Expansion (variable player powers) in Game options.\nExtract the entire ZIP; keep art next to index.html. Open index.html in a desktop browser.\nUse local setup to choose Human, HAL, Skynet or Ultron seats, normal/simultaneous actions and normal/mirrored homes. Cards are public; Objective points are awarded only at final scoring. The Dolphin System uses the corrected approved artwork: three size-one planets, one sun and one warp, without a home planet. New games use its calibrated geometry and automatically choose a random valid placement bordering only the Dolphin player's home; older saves retain their recorded layout and placement. Ultron plans around public Objectives and Power Animal abilities; HAL and Skynet are unchanged. No online rooms or community services are available. Browser connections/forms are blocked by the build's offline policy.\nExpansion saves/preferences use a separate namespace. Exported game records have an expansion filename and edition/baseline metadata. Base-game saves and online seats are not imported.\nOn iPhone, the Files preview cannot run the game reliably; use a local static HTTP server and Safari for device tests.\nKeep this build and its exported test games separate from production. No expansion merge/deployment has been authorised.\n`,
);
mkdirSync("work/expansion", { recursive: true });
const archive = resolve(`work/expansion/space-force-${version}-local.zip`);
execFileSync(process.platform === "win32" ? "python" : "python3", [
  "-c",
  `from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import sys
root=Path('work/portable')
with ZipFile(sys.argv[1], 'w', ZIP_DEFLATED, compresslevel=9) as z:
    for p in sorted(root.rglob('*')):
        if p.is_file(): z.write(p,p.relative_to(root))
with ZipFile(sys.argv[1]) as z:
    assert z.testzip() is None
    assert 'index.html' in z.namelist() and 'EXPANSION-BUILD.json' in z.namelist()
`,
  archive,
]);
const sha = createHash("sha256").update(readFileSync(archive)).digest("hex");
writeFileSync(
  "work/expansion/SHA256SUMS.txt",
  `${sha}  space-force-${version}-local.zip\n`,
);
console.log(JSON.stringify({ archive, sha256: sha }));
