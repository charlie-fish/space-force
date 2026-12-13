# Offline expansion workspace

This branch/worktree is reserved for the designer's offline expansion experiment, based on v3.0.0. These constraints apply while working in the expansion worktree or on an `expansion/` branch.

- Keep changes on `expansion/offline`. Do not merge to main, push to the Sites source repository, publish a stable release, deploy to Sites, or use the production database until the user explicitly requests live integration of the reviewed expansion.
- Build playtests with `npm run package:expansion`. Use separate browser-storage keys and labelled local exports. Never import or overwrite base-game saves/online seats automatically. Do not remove the offline connection policy to make tests pass.
- Use local fixtures/databases for development tests; no production API calls. The base-game checkout is `/workspace/space-force`; this separate worktree is `/workspace/space-force-expansion`.
- Preserve v3.0.0 and the existing regression fixtures. The designer supplied twelve Objectives and twelve Power Animals, with interaction rulings recorded in docs/EXPANSION_RULES.md. Implement those rules; do not invent further expansion content. Add new rule/content version boundaries when implementing actual expansion rules, and record deterministic scenarios and balance evidence separately.
- GitHub Actions may test/package this branch and provide offline artifacts. It must not deploy it. Review branch-only guards, rules, assets, compatibility and online handling together when the designer later asks to integrate.

See docs/EXPANSION_WORKFLOW.md and catalog/expansion-baseline.json.
