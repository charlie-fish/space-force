# Ultron offline comparison · expansion.3

13 December 2026

Computer (Ultron) won **11 of 24** seeded comparison games (**45.8%**). The same designated seat using unchanged Skynet won **7 of 24** (**29.2%**). Every game completed and replayed exactly; no final-run cases were excluded. A shared victory contributes its fraction of a win; the game's ordinary Credit tie-break still applies.

One Ultron played against Skynets. A second run replaced that Ultron seat with Skynet, retaining the initial seed, count, action mode, home-layout option and designated seat. There are four pairs per player count: two seeds across normal/simultaneous turns and normal/mirrored homes. Decisions can change later random draw order; the two runs share initial conditions, not an artificially fixed sequence of later outcomes.

| Players | Pairs | Ultron wins | Skynet wins | Ultron mean margin | Skynet mean margin | Ultron Objectives | Skynet Objectives |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 2 | 4 | 3 | 3 | +1.50 | +1.50 | 2/4 | 2/4 |
| 3 | 4 | 2 | 2 | -0.25 | -0.25 | 3/4 | 3/4 |
| 4 | 4 | 3 | 1 | +0.75 | -0.75 | 2/4 | 0/4 |
| 5 | 4 | 1 | 0 | -2.00 | -4.00 | 2/4 | 1/4 |
| 6 | 4 | 1 | 1 | -1.50 | -2.75 | 3/4 | 2/4 |
| 7 | 4 | 1 | 0 | +0.25 | -2.00 | 2/4 | 0/4 |

Margins are points relative to the strongest rival; an equal point score may still win or lose on Credits. These are small development samples, including cases used while selecting the policy. They are not statistically independent validation, proof of human difficulty, or evidence that every Tribe is balanced. The two-player policy retains Skynet's tactical planner with additional Objective-aware bidding, Tech decisions and Genesis placement; it matches the baseline's outcomes in these four examples.

## Chosen behaviour

- Keep Skynet's opening and round plans. A broad replacement planner scored worse, particularly in heads-up play.
- Compare the last two normal action slots with the Objective bonus in games with three or more players. Use the same public rule queries for movement, combat protection, capacity and production.
- Preserve the Wealthy threshold in final bidding where appropriate. Evaluate whether a Tech's point and effect justify losing an Objective bonus. Flexible Economy can complete Cautious before final scoring.
- Consider legal excess ordinary-Ship sacrifices for Economical or Wealthy while weighing the patrol point. Sparkly Ships remain unavailable to sacrifice.
- Spend permanent Chameleon/Newt slots on valuable changes. Keep useful early credit allocations; use Stork reinforcement reach and public Objective-aware planet choices. Choose which Tortoise rockets protect useful scoring presence.

HAL and Skynet sources and policies are unchanged. An earlier experiment found a legacy Chameleon/Event command issue when substituting an action forced to be Invested. Ultron records the performed action and the original slot separately. That earlier issue did not occur in the final 48-game corpus.

## Records and reproduction

The [summary](../catalog/expansion/ultron-1-comparison.json) records source/compiled hashes, counts and development-machine timings. The [compressed corpus](../catalog/expansion/ultron-1-comparison.json.gz) contains the **48 full final game records**, including configuration, Tribes, commands, final board, scores and winners. These are synthetic computer games, separate from live records.

After test compilation, run:

```sh
node scripts/benchmark-ultron.mjs --validation --label=release
node scripts/benchmark-ultron.mjs --validation --ablation
node scripts/summarize-ultron.mjs
```

Use `--counts=2,4` for a smaller player-count sample, with a separate `--label`. The summary script requires the full 24-case campaigns. Re-running replaces the local benchmark outputs. Human playtests and a larger rotated-seat matrix remain useful next checks.
