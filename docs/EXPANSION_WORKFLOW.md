# Offline expansion development

13 December 2026 · Designer-confirmed development constraint

Freeze the current base game at **v3.0.0**. Develop the expansion on **`expansion/offline`**, initially branched from that exact tag, in the separate `/workspace/space-force-expansion` worktree. The normal `/workspace/space-force` checkout and `main` remain the base-game release/deployment workspace. GitHub branch pushes retain source history; they do not publish the expansion to the live Site.

## Offline playtests

- Give the expansion a clearly labelled local-only launcher, separate browser-storage keys and separate exported game records. Never overwrite an existing base-game save or reuse a saved online seat.
- Provide portable ZIP builds for shared-device play against humans, HAL, Skynet and Ultron. Extract each build into its own folder and retain the whole `art` directory. Downloading/updating the ZIP requires a connection; playing the extracted desktop build does not.
- Keep online-room, community-signup, admin and production-service calls out of the expansion launcher. Do not deploy this branch to Sites or connect its tests to the live D1 database. Development HTTP tests may use isolated local test servers/databases.
- Label builds by expansion revision and baseline. Record maps/seeds, player count, rules/options, human/computer roster, move history, completed/unfinished status and scores in local test exports. Keep balancing evidence separate from ordinary production game records.
- Do not invent expansion content. Implement the supplied rules/assets in small versioned changes, with specific scenarios and deterministic comparisons against the baseline. Add separate expansion rule/content identities when its actual rules change; preserve the old baseline fixtures and save boundaries.

The designer has supplied the expansion rules. Revision `3.0.0-expansion.1` implements the twelve Objectives and twelve Power Animals for offline playtesting; it is not a balance claim. See [confirmed rules and playtest notes](EXPANSION_RULES.md).

## Prepared workspace

The offline branch starts at v3.0.0 commit `aef6da914564705a8c617152296016ab3a330b04` and now uses application identity `3.0.0-expansion.10`. Its main entry mounts local setup directly, without constructing an online client or community controls. Browser-storage keys are prefixed with `space-force.expansion.v3:`. Exports use `space-force-expansion-` filenames and include edition/baseline fields. A Content Security Policy blocks connections and native form submission, including when served from local HTTP.

Run `npm ci`, then `npm run package:expansion` with Node.js 24 and Python 3. ZIP/checksum files appear in `work/expansion/`. The ZIP contains the complete offline client/art, START-HERE instructions and EXPANSION-BUILD.json with the baseline, source revision and dirty-build flag. The branch's `Offline expansion playtest` Actions workflow tests and packages each push, retaining downloadable artifacts for 90 days; it contains no deployment step. Preserve any build/results needed longer in the local playtest archive.

## Integration after testing

Keep experimental changes on `expansion/offline`; do not merge them into `main`, push them to the Site source repository, publish a stable expansion release or deploy them until the designer asks to integrate the reviewed expansion. When that request arrives, prepare a reviewable PR covering the final rules, assets, balance evidence, compatibility/migration plan, base-game regression checks, online/private-state handling and rollout. Remove or adapt branch-only offline guards as part of that explicit integration. Do not silently turn the live base game into an experimental build.

Current unexpanded release: [v3.0.0](https://github.com/charlie-fish/space-force/releases/tag/v3.0.0). General remaining work stays in [NEXT_PHASE.md](NEXT_PHASE.md).
