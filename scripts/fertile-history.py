"""Keep each full-study Fertile cohort separate and verify it against final boards."""
from collections import defaultdict
from fractions import Fraction
from pathlib import Path
import csv
import gzip
import hashlib
import json

root = Path('catalog/expansion')
out = root / 'fertile-history'
rows, sources = [], []
for study, target in [('ultron-2', 4), ('cards-2', 4), ('cards-3', 4), ('cards-4', 3)]:
    source = root / study
    summary = json.loads((source / 'summary.json').read_text())
    totals = defaultdict(lambda: {'n': 0, 'wins': 0, 'met': 0, 'share': Fraction(0)})
    games = set()
    with gzip.open(source / 'games.jsonl.gz', 'rt') as f:
        for line in f:
            r = json.loads(line)
            assert r['c']['id'] not in games
            games.add(r['c']['id'])
            g = r['final']
            assert g['phase'] == 'finished' and g['winners']
            for p in r['result']['players']:
                if p['objective'] != 'fertile':
                    continue
                id = p['player']
                met = sum(sum(q['owners'][id] for q in s['planets']) >= 3 for s in g['systems']) >= target
                assert met == p['objectiveMet']
                win = id in g['winners']
                assert win == p['win']
                share = Fraction(1, len(g['winners'])) if win else Fraction(0)
                assert abs(float(share) - p['winShare']) < 1e-12
                t = totals[r['c']['count']]
                t['n'] += 1
                t['wins'] += int(win)
                t['met'] += int(met)
                t['share'] += share
    assert len(games) == 1440
    sources.append({'study': study, 'application': summary['application'], 'games': len(games),
                    'games_sha256': hashlib.sha256((source / 'games.jsonl.gz').read_bytes()).hexdigest()})
    for n in range(2, 8):
        t = totals[n]
        assert t['n'] == {2: 72, 3: 72, 4: 96, 5: 60, 6: 72, 7: 84}[n]
        rows.append({'application': summary['application'], 'study': study, 'players': n,
                     'settlements_per_system': 3, 'systems_required': target,
                     'appearances': t['n'], 'winning_players': t['wins'], 'objective_completed': t['met'],
                     'win_rate_pct': 100 * t['wins'] / t['n'],
                     'win_share_pct': float(100 * t['share'] / t['n']),
                     'objective_completion_pct': 100 * t['met'] / t['n']})
out.mkdir(exist_ok=True)
with (out / 'fertile-history.csv').open('w', newline='') as f:
    writer = csv.DictWriter(f, fieldnames=list(rows[0]))
    writer.writeheader()
    writer.writerows(rows)
(out / 'fertile-history.json').write_text(json.dumps({'sources': sources, 'rows': rows}, indent=2) + '\n')
lines = ['# Fertile: all comparable expansion balance studies', '',
    'Two distinct requirements were tested in the full 1,440-game Tribe studies: at least three Settlements in each of four different systems (expansion.5–.7), then at least three in each of three systems (expansion.8). Expansion.9 restores four systems; it has not had a new balance study.', '',
    'Each cell is **win rate / Objective completion rate**. Win rate counts sole or joint victory as a win; completion includes all Fertile players, including those who lost. This differs slightly from the fractional win share used for expectation-based rankings and the previous balance comparison, which splits ties equally. Both measures and exact counts appear in the CSV.', '',
    '| Build | Systems required | 2 players | 3 players | 4 players | 5 players | 6 players | 7 players |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |']
for study, target in [('ultron-2', 4), ('cards-2', 4), ('cards-3', 4), ('cards-4', 3)]:
    group = [r for r in rows if r['study'] == study]
    lines.append('| ' + group[0]['application'] + ' | ' + str(target) + ' | ' + ' | '.join(
        f"{r['win_rate_pct']:.1f}% / {r['objective_completion_pct']:.1f}%" for r in group) + ' |')
lines += ['', 'Each cohort has 456 Fertile appearances: 72, 72, 96, 60, 72 and 84 at two through seven players. These are the same controlled schedules with one Ultron policy; different cards and Lions starting-Tech selections changed between cohorts. They should not be pooled as independent repetitions or interpreted as isolating Fertile’s causal effect.', '',
    'The raw win rate can exceed the equal-chance reference slightly when games have joint winners. The separate 144-Tribe ranking uses fractional win shares against 1/player-count, giving each count equal weight. There are only 5–8 appearances per individual Tribe/count cell.', '',
    'Reproduce with `python scripts/fertile-history.py`. All success counts were recomputed directly from the archived final boards using their historical system requirement and checked against the stored results. No game was rescored under the restored rule or rerun. Source corpus hashes are in fertile-history.json.', '']
(out / 'README.md').write_text('\n'.join(lines))
(out / 'SHA256SUMS.txt').write_text(''.join(f"{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.name}\n" for p in sorted(out.iterdir()) if p.is_file() and p.name != 'SHA256SUMS.txt'))
print(json.dumps({'cohorts': 4, 'games_checked': 5760, 'Fertile_appearances': sum(r['appearances'] for r in rows), 'rows': len(rows)}))
