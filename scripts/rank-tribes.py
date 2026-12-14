"""Rank a historical Tribe study by its equally weighted relative win share."""
from collections import defaultdict
from fractions import Fraction
from pathlib import Path
import csv
import gzip
import hashlib
import json
import sys

source = Path(sys.argv[1] if len(sys.argv) > 1 else 'catalog/expansion/cards-4')
out = Path(sys.argv[2] if len(sys.argv) > 2 else 'catalog/expansion/cards-4-ranking')
assert source.resolve() != out.resolve(), 'Keep the historical report unchanged'
summary = json.loads((source / 'summary.json').read_text())
cells = defaultdict(lambda: {'n': 0, 'wins': 0, 'share': Fraction(0)})
seen = set()
with gzip.open(source / 'games.jsonl.gz', 'rt') as f:
    for line in f:
        r = json.loads(line)
        assert r['c']['id'] not in seen
        seen.add(r['c']['id'])
        g = r['final']
        assert g['phase'] == 'finished' and g['winners']
        for p in r['result']['players']:
            player = g['players'][p['player']]
            tribe = player['tribe']
            assert (tribe['objective'], tribe['animal']) == (p['objective'], p['animal'])
            share = Fraction(1, len(g['winners'])) if p['player'] in g['winners'] else Fraction(0)
            assert abs(float(share) - p['winShare']) < 1e-12
            assert bool(share) == p['win']
            name = next(t['tribe'] for t in summary['tribes']
                        if t['objective'].lower() == p['objective'] and t['animal'].lower() == p['animal'])
            cell = cells[name, r['c']['count']]
            cell['n'] += 1
            cell['wins'] += int(p['win'])
            cell['share'] += share
assert len(seen) == summary['games'] == 1440
names = sorted({name for name, _ in cells})
assert len(names) == 144 and len(cells) == 864
rows = []
exact = {}
for name in names:
    ratios = []
    gaps = []
    row = {'tribe': name, 'appearances': 0}
    for n in range(2, 8):
        c = cells[name, n]
        assert c['n'] == {2: 6, 3: 6, 4: 8, 5: 5, 6: 6, 7: 7}[n]
        share = c['share'] / c['n']
        ratios.append(share * n - 1)
        gaps.append(share - Fraction(1, n))
        row['appearances'] += c['n']
        row[f'{n}p_appearances'] = c['n']
        row[f'{n}p_win_rate_pct'] = float(Fraction(c['wins'], c['n']) * 100)
        row[f'{n}p_win_share_pct'] = float(share * 100)
        row[f'{n}p_relative_to_expected_pct'] = float(ratios[-1] * 100)
    score = sum(ratios) / 6 * 100
    exact[name] = score
    row['relative_to_expected_pct'] = float(score)
    row['mean_win_share_gap_pp'] = float(sum(gaps) / 6 * 100)
    rows.append(row)
assert sum(exact.values()) == 0
assert sum(r['appearances'] for r in rows) == summary['player_results'] == 5472
rows.sort(key=lambda r: (-exact[r['tribe']], r['tribe']))
for i, row in enumerate(rows):
    row['rank'] = (rows[i-1]['rank'] if i and exact[row['tribe']] == exact[rows[i-1]['tribe']] else i+1)
    row['score_fraction'] = str(exact[row['tribe']])
out.mkdir(parents=True, exist_ok=True)
metadata = {
    'application': summary['application'], 'strategy': summary['strategy'],
    'source': str(source), 'source_games_sha256': hashlib.sha256((source / 'games.jsonl.gz').read_bytes()).hexdigest(),
    'games': 1440, 'player_results': 5472, 'tribes': 144,
    'rule_note': 'Historical expansion.8 results with three-system Fertile; not a rerun or a rescore under expansion.9.',
    'method': '100 * mean over n=2..7 of (win share at n players / (1/n) - 1). Equal weight for all six counts; shared victories split equally.',
    'ties': 'Equal exact scores share a competition rank; alphabetical order within ties.',
    'rows': rows,
}
(out / 'ranking.json').write_text(json.dumps(metadata, indent=2) + '\n')
fields = ['rank', 'tribe', 'relative_to_expected_pct', 'mean_win_share_gap_pp', 'appearances', 'score_fraction']
fields += [key for key in rows[0] if key not in fields]
with (out / 'ranking.csv').open('w', newline='') as f:
    writer = csv.DictWriter(f, fieldnames=fields)
    writer.writeheader()
    writer.writerows(rows)
lines = ['# Expansion.8: all 144 Tribes ranked against expectation', '',
    'These are the original 1,440 completed expansion.8 Ultron self-play games (5,472 player results). Fertile required three Settlements in each of three systems in this study. The later restoration to four systems has not been applied to these results. No games were rerun.', '',
    'The score is the mean of six relative differences: 100 × (win share ÷ equal-chance share − 1), with equal weight for 2, 3, 4, 5, 6 and 7 players. Equal-chance share is 1/player-count. Tied victories are split equally. +50% means 1.5 times the expected win share; −50% means half. This is a relative percentage, not a percentage-point difference or a significance score.', '',
    'There are only 5–8 appearances per Tribe/count cell (38 per Tribe overall), in controlled deals using one Ultron policy. Normal and simultaneous actions are equally represented overall. Other Tribes and card interactions affect the results; the order is preliminary and does not establish optimal human strength. Exact-score ties share a rank, with names alphabetical within ties.', '',
    'ranking.csv includes all six player-count win rates, win shares, sample sizes, and the alternative mean percentage-point gap. ranking.json retains exact score fractions. Reproduce with `python scripts/rank-tribes.py catalog/expansion/cards-4 catalog/expansion/cards-4-ranking`. The original cohort and its checksums remain unchanged.', '',
    '| Rank | Tribe | Above/below expected |', '| ---: | --- | ---: |']
lines += [f"| {r['rank']} | {r['tribe']} | {r['relative_to_expected_pct']:+.2f}% |" for r in rows]
(out / 'README.md').write_text('\n'.join(lines) + '\n')
(out / 'SHA256SUMS.txt').write_text(''.join(f"{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.name}\n" for p in sorted(out.iterdir()) if p.is_file() and p.name != 'SHA256SUMS.txt'))
print(json.dumps({'games': len(seen), 'tribes': len(rows), 'top': rows[:5], 'bottom': rows[-5:]}, indent=2))
