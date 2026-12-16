/** Restore the published comparison policy from Git, without network access or dependencies. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  renameSync,
} from "node:fs";
import { resolve } from "node:path";
const tag = "v4.2.0",
  target = resolve(process.argv[2] ?? "work/ultron-base-before-4.2.0");
if (existsSync(target)) {
  const version = readFileSync(`${target}/version.js`, "utf8");
  assert.match(version, /RELEASE_VERSION = "4\.2\.0"/);
  console.log("Published v4.2.0 comparison policy is already available.");
} else {
  const root = resolve("work/ultron-base-source-4.2.0");
  mkdirSync(root, { recursive: true });
  const archive = resolve(root, "source.tar");
  execFileSync("git", [
    "archive",
    "--format=tar",
    `--output=${archive}`,
    tag,
    "src",
    "package.json",
    "tsconfig.json",
    "tsconfig.tests.json",
  ]);
  execFileSync("tar", ["-xf", archive, "-C", root]);
  execFileSync(
    resolve("node_modules/.bin/tsc"),
    ["-p", resolve(root, "tsconfig.tests.json")],
    { stdio: "inherit" },
  );
  renameSync(resolve(root, "work/compiled"), target);
  const commit = execFileSync("git", ["rev-parse", `${tag}^{commit}`], {
    encoding: "utf8",
  }).trim();
  writeFileSync(
    resolve(target, "BASELINE.json"),
    JSON.stringify({ tag, commit }, null, 2) + "\n",
  );
  console.log(`Prepared ${tag} at ${target}.`);
}
