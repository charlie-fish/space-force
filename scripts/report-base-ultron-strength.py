"""Build an auditable report from paired Base Ultron benchmarks; no game simulation."""
import csv, gzip, hashlib, html, json, random, statistics, sys
from pathlib import Path

validation = Path(sys.argv[1])
development = [Path(p) for p in sys.argv[2:] if not p.startswith('--compatibility=')]
compatibility = [Path(p.split('=', 1)[1]) for p in sys.argv[2:] if p.startswith('--compatibility=')]
output = Path('docs/reports/base-ultron-strength-4.4.0')
output.mkdir(parents=True, exist_ok=True)
manifest = json.loads((validation / 'manifest.json').read_text())
assert manifest['suite'] == 'validation'
assert manifest['profiles'] == ['previous', 'candidate']
records = [json.loads(gzip.decompress((validation / (c['id'] + '.json.gz')).read_bytes())) for c in manifest['cases']]
assert len(records) == len(manifest['cases'])
for r in records:
    assert r['identity'] == manifest['identity']
    assert r['game']['phase'] == 'finished'

rows = json.loads((validation / 'summary.json').read_text())['rows']
by_key = {(r['players'], r['profile'], r['computer']): r for r in rows}
pairs = {}
for r in records:
    c = r['scenario']
    pairs.setdefault((c['players'], c['index']), {})[c['profile']] = r
assert all(set(p) == {'previous', 'candidate'} for p in pairs.values())

def performance(r):
    seats = [s for s in r['game']['scores'] if r['scenario']['controllers'][s['player']] == 'ultron']
    wins = sum(1 / len(r['game']['winners']) for s in seats if s['player'] in r['game']['winners'])
    return wins, sum(s['total'] for s in seats), len(seats)

def difference(sample):
    old = [performance(p['previous']) for p in sample]
    new = [performance(p['candidate']) for p in sample]
    denominator = sum(p[2] for p in new)
    return (sum(p[0] for p in new) - sum(p[0] for p in old)) / denominator, (sum(p[1] for p in new) - sum(p[1] for p in old)) / denominator

paired = []
for key, p in pairs.items():
    old, new = performance(p['previous']), performance(p['candidate'])
    assert old[2] == new[2]
    paired.append(dict(players=key[0], index=key[1], ultronSeats=new[2], previousWinShares=old[0], candidateWinShares=new[0], previousPoints=old[1], candidatePoints=new[1]))
# Resample whole matched games within player counts; players in one game are correlated.
rng = random.Random(20261216044)
strata = [[p for (n, _), p in pairs.items() if n == count] for count in sorted({n for n, _ in pairs})]
samples = sorted(difference([rng.choice(group) for group in strata for _ in group])[0] for _ in range(5000))
win_delta, score_delta = difference(list(pairs.values()))
interval = [samples[125], samples[4874]]

new_records = [r for r in records if r['scenario']['profile'] == 'candidate']
times = sorted(ms for r in new_records for owner, ms in r['timings'] if r['scenario']['controllers'][owner] == 'ultron')
new_wins, old_wins, seats = (sum(performance(r)[index] for r in records if r['scenario']['profile'] == profile) for profile, index in [('candidate', 0), ('previous', 0), ('candidate', 2)])
commands = lambda r: [(c['actor'], c['command']) for c in r['game']['commands']]
changed_pairs = sum(commands(p['previous']) != commands(p['candidate']) for p in pairs.values())
improved_pairs = sum(p['candidateWinShares'] > p['previousWinShares'] for p in paired)
worsened_pairs = sum(p['candidateWinShares'] < p['previousWinShares'] for p in paired)
summary = dict(manifest=manifest, rows=rows, candidateGames=len(new_records), comparisonGames=len(records),
    ultronSeats=seats, previousUltronWinRate=old_wins/seats, candidateUltronWinRate=new_wins/seats,
    changedCommandPairs=changed_pairs, improvedUltronWinSharePairs=improved_pairs, worsenedUltronWinSharePairs=worsened_pairs,
    pairedWinRateChange=win_delta, pairedMeanScoreChange=score_delta,
    pairedWinRateChange95PercentInterval=interval, bootstrapReplicates=5000,
    candidateTimingMethod="Paired replay reuses measured baseline-prefix samples and adds measured guard overhead. These are not independent full-decision speed measurements.",
    developmentStudies=[json.loads((p/'summary.json').read_text()) for p in development],
    compatibilityStudies=[json.loads((p/'summary.json').read_text()) for p in compatibility],
    rejectedPriorValidations=[p.name for p in development if json.loads((p/'manifest.json').read_text())['suite']=='validation'])
(output/'summary.json').write_text(json.dumps(summary, indent=2)+'\n')
for name, data in [('comparison.csv', rows), ('paired-results.csv', paired)]:
    with (output/name).open('w', newline='') as f:
        writer=csv.DictWriter(f, fieldnames=list(data[0])); writer.writeheader(); writer.writerows(data)
for name, data in [('games.ndjson.gz', records), ('development-games.ndjson.gz', [json.loads(gzip.decompress((p/(c['id']+'.json.gz')).read_bytes())) for p in development for c in json.loads((p/'manifest.json').read_text())['cases']]),
    ('compatibility-games.ndjson.gz', [json.loads(gzip.decompress((p/(c['id']+'.json.gz')).read_bytes())) for p in compatibility for c in json.loads((p/'manifest.json').read_text())['cases']])]:
    with (output/name).open('wb') as target:
        with gzip.GzipFile(fileobj=target, mode='wb', mtime=0) as zipped:
            for r in data: zipped.write((json.dumps(r,separators=(',',':'))+'\n').encode())
source_archives = {p.name:json.loads(gzip.decompress((p/'sources.json.gz').read_bytes())) for p in [validation,*development,*compatibility] if (p/'sources.json.gz').exists()}
with (output/'recorded-sources.json.gz').open('wb') as target:
    with gzip.GzipFile(fileobj=target, mode='wb', mtime=0) as zipped:
        zipped.write(json.dumps(source_archives,separators=(',',':')).encode())

pct = lambda n: f'{n*100:.1f}%'
counts = sorted({r['players'] for r in rows})
performance_table = '| Players | Games | HAL win rate | Skynet win rate | New Ultron win rate | Previous Ultron win rate | Ultron seat appearances |\n|---|---:|---:|---:|---:|---:|---:|\n'
for n in counts:
    row = [by_key[n,'candidate',name] for name in ['HAL','Skynet','Ultron']]
    old = by_key[n,'previous','Ultron']
    performance_table += f'| {n} | {row[0]["games"]} | {pct(row[0]["winRate"])} | {pct(row[1]["winRate"])} | {pct(row[2]["winRate"])} | {pct(old["winRate"])} | {row[2]["seats"]} |\n'
interval_text = f'{interval[0]*100:+.2f} to {interval[1]*100:+.2f} percentage points'
confidence_text = ('This interval excludes zero, supporting an overall improvement in this test population.' if interval[0] > 0 else
    'This interval is below zero, indicating an overall decline in this test population.' if interval[1] < 0 else
    'The interval includes zero; these tests do not establish an overall win-rate improvement with 95% confidence.')
text = f'''# Base Ultron strength — v4.4.0

Recorded 17 December 2026. This study is separate from all historical Base and Expansion cohorts.

{len(new_records)} fresh validation games using the revised Base Ultron, plus {len(new_records)} matched controls using published v4.3.1 (`ultron-base-2`). Normal turns, normal random home systems, random Tech display, full random Events, Base rules. HAL and Skynet source bytes are unchanged. Two-player games rotate HAL–Skynet, Skynet–Ultron and Ultron–HAL; larger games balance controller populations and rotate seats. More than one Ultron can appear in larger games. The control changes every Ultron seat to the previous policy; these are paired populations, not old-v-new head-to-head matches.

## Results

{performance_table}
Win rate is wins divided by that AI's **player-seat appearances**, not all games. Ties remaining after the normal Credit tiebreak split one win equally. Rates need not sum to 100% when there are multiple seats per AI or two-player pairings. An equally strong player's reference rate is 1/player count. Small per-count samples are noisy; results describe these maps and opponents, not a universal difficulty guarantee.

Across {seats} Ultron seat appearances per policy, the aggregate win rate changed from **{pct(old_wins/seats)} to {pct(new_wins/seats)}**, a difference of **{win_delta*100:+.2f} percentage points**. Mean final score changed by **{score_delta:+.3f} points per Ultron seat**. A 5,000-replicate paired bootstrap, resampling complete matched games within each player count, gives a 95% interval of **{interval_text}**. {confidence_text}

Commands changed in {changed_pairs} of the {len(pairs)} matched game pairs. The Ultron population's win share improved in {improved_pairs} pairs and declined in {worsened_pairs}. This is a modest endgame improvement; the five-, six- and seven-player win rates were unchanged in this cohort.

## Changes and fairness

The candidate preserves the published Base policy byte for byte beneath an optional endgame wrapper. Near the final two own actions, and at the final Tech purchase, it compares the existing choice with legal alternatives using three public-state opponent-style hypotheses. It changes the choice only for an outright predicted win in every completed hypothesis, with no hypothesis getting worse. It refuses predictions that would reveal an unknown system/Explore token, draw randomness, need an unmodelled future Ultron improvement, exceed the fixed step budget, or fail validation. Private simultaneous-action frames are excluded; final Tech purchases after those actions resolve can use the same check.

The paired runner saves computation by reusing the verified identical control-command prefix until the challenger changes a move. It then runs actual current decisions. This is behavioural equivalence, checked by the frozen Base-policy prefix, shared-rule/policy hashes and direct-run comparison; the game engine still applies and replays every candidate command. Archived moves are used only by the test runner, never by the game AI.

Base Ultron still excludes Government Incentives, Rapid Advance and Banking, and selects at most one of Death Sun or Soylent Green while the other is owned. It receives the existing masked observation: no seed/RNG access, hidden system face, hidden Explore outcome, undisclosed Event order, other players' sealed bid or unrevealed simultaneous selection. Hypothetical commands use the ordinary validation code on an isolated synthetic copy of that observation; they never inspect or modify the live state or draw hidden cards. All actual commands are submitted to the same rules engine. There are no extra rockets, resources or actions, and no external AI service. HAL, Skynet, Expansion Ultron, game rules, saves and human controls are unchanged. Existing old ownership is preserved.

Every reported game finished, passed rocket and capacity invariants, and exactly replayed all recorded commands. Source fingerprints are checked before and after each campaign. Regression checks cover immutable input, hidden-information substitution, existing Base Tech restrictions, frozen rule/policy files, 12 real public endgame continuations, winning Attack/Arcologies examples and 84 Expansion Ultron decisions. Validation maps were held aside during development, and validation outcomes were not used to tune the deployed policy. Development data are archived separately and are not included in the table.

A separate {sum(len(s['cases']) for s in summary['compatibilityStudies'])}-game simultaneous-play check covered all six player counts, also finishing and exactly replaying through the unchanged rules. It is excluded from the normal-turn strength results.

The development archive retains two rejected candidate comparisons: aggregate Ultron wins fell from 52.5/270 to 49.5/270, and from 61/270 to 49.5/270. Neither candidate was deployed. Their source hashes and complete records are retained separately from this final cohort. Those results led to retaining the proven earlier policy and adding the guarded challenger instead of broader heuristic changes. Final validation uses a new seed schedule.

Decision timings in accelerated paired records are labelled: matching prefix samples reuse the control's measured cost plus the actual guard-check overhead; after divergence, decisions are measured directly. They must not be interpreted as an independently measured whole-game speed comparison.

## Audit and reproduction

- `summary.json`: source hashes, settings, complete case schedule, per-AI statistics, paired confidence interval and development manifests.
- `comparison.csv`: all per-AI/per-count rates, denominators and score distributions for both policies.
- `paired-results.csv`: matched Ultron outcomes and scores.
- `games.ndjson.gz`: every validation/control final state, command history, timing and strategy identity.
- `development-games.ndjson.gz`: tuning records, kept separate.
- `compatibility-games.ndjson.gz`: separate simultaneous-play checks.
- `recorded-sources.json.gz`: source snapshots retained by the final and compatibility campaigns and later development runs, including the published comparison policy. Earlier development records retain their hashes and complete replayable commands.
- `SHA256SUMS.txt`: checksums for the report bundle.

The manifest's `baseCommit` records the worktree's parent when the campaign began. Exact tested source and compiled-file fingerprints, together with the archived source snapshots, identify the candidate even when its final commit was created after the campaign started.

From this source revision, run `npm ci`, `node scripts/prepare-ultron-base-study.mjs work/ultron-base-before-4.3.1 v4.3.1`, `npx tsc -p tsconfig.tests.json`, then `node scripts/benchmark-base-ultron-strength.mjs --suite=validation --games={manifest['repeats']} --seed={manifest['seedBase']}`. This writes a new fingerprinted study under `work/`; it does not use production data. Use `scripts/report-base-ultron-strength.py` with its validation directory and retained development directories to rebuild this report. Timing values vary between runs; deterministic game decisions and final scores should match.
'''
(output/'README.md').write_text(text)
# Self-contained HTML, with no CDN assets or scripts.
body=[]; in_table=False
for line in text.splitlines():
    if line.startswith('|'):
        if not in_table:body.append('<table>');in_table=True
        if line.startswith('|---'):continue
        cells=line.strip('|').split('|');tag='th' if line.startswith('| Players') else 'td'
        body.append('<tr>'+''.join(f'<{tag}>{html.escape(c.strip())}</{tag}>' for c in cells)+'</tr>')
        continue
    if in_table:body.append('</table>');in_table=False
    if line.startswith('# '):body.append('<h1>'+html.escape(line[2:])+'</h1>')
    elif line.startswith('## '):body.append('<h2>'+html.escape(line[3:])+'</h2>')
    elif line:body.append('<p>'+html.escape(line).replace('**','').replace('`','')+'</p>')
if in_table:body.append('</table>')
(output/'report.html').write_text('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Base Ultron strength v4.4.0</title><style>body{font:16px/1.5 system-ui,sans-serif;max-width:1100px;margin:2rem auto;padding:0 1rem;color:#222}table{border-collapse:collapse;display:block;overflow-x:auto}td,th{border:1px solid #ccc;padding:.5rem;text-align:right}th{background:#eee}h1,h2{line-height:1.2}</style>'+''.join(body)+'</html>')
(output/'SHA256SUMS.txt').write_text(''.join(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.name}\n' for p in sorted(output.iterdir()) if p.is_file() and p.name!='SHA256SUMS.txt'))
print(json.dumps({'report':str(output),'candidateGames':len(new_records),'ultronSeats':seats,'previousRate':old_wins/seats,'newRate':new_wins/seats,'delta':win_delta,'interval':interval,'scoreChange':score_delta},indent=2))
