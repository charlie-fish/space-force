"""Compare every full Tribe cohort and rank cards using exact fractional wins."""
from collections import defaultdict
from fractions import Fraction
from pathlib import Path
import csv
import gzip
import hashlib
import html
import json
import sys

current = Path(sys.argv[1] if len(sys.argv) > 1 else 'catalog/expansion/cards-8')
out = Path(sys.argv[2]) if len(sys.argv) > 2 else current
spec = json.loads(gzip.decompress((current / 'manifest.json.gz').read_bytes()))
current_id = spec['study_id']
studies = ['ultron-2'] + [f'cards-{i}' for i in range(2, int(current_id.split('-')[-1])+1)]
parent = current.parent
history, by_count, fertile, fleet, wealthy, sources = [], [], [], [], [], []
latest = {}
for study in studies:
    root = current if study == current_id else parent / study
    if not (root / 'games.jsonl.gz').exists():
        root = current / 'baseline' if study == spec['previous_study'] else current / 'historical' / study
    summary = json.loads((root / 'summary.json').read_text())
    stats = {dimension: defaultdict(lambda: {'n': 0, 'wins': 0, 'met': 0, 'share': Fraction(0)})
             for dimension in ['Objectives', 'Animals', 'Tribes']}
    seen = set()
    revision = 1 if study == 'ultron-2' else int(study.split('-')[-1])
    settlements, systems = (4, 3) if revision >= 5 else (3, 3) if revision == 4 else (3, 4)
    def fleet_target(objective, count):
        if revision >= 6:
            return 8
        if objective == 'economical':
            return 6 if count <= 3 else 8
        return 7 if count <= (2 if revision == 1 else 3) else 10
    def wealthy_target(count):
        return 6 if revision >= 7 else 7 if revision >= 2 else 10 if count == 2 else 6
    tribe_names = {(t['objective'].lower(), t['animal'].lower()): t['tribe'] for t in summary['tribes']}
    objective_names = {t['objective'].lower(): t['objective'] for t in summary['tribes']}
    animal_names = {t['animal'].lower(): t['animal'] for t in summary['tribes']}
    with gzip.open(root / 'games.jsonl.gz', 'rt') as f:
        for line in f:
            r = json.loads(line)
            assert r['c']['id'] not in seen
            seen.add(r['c']['id'])
            g = r['final']
            assert g['phase'] == 'finished' and g['winners']
            for p in r['result']['players']:
                win = p['player'] in g['winners']
                share = Fraction(1, len(g['winners'])) if win else Fraction(0)
                assert win == p['win'] and abs(float(share) - p['winShare']) < 1e-12
                if p['objective'] == 'fertile':
                    met = sum(sum(q['owners'][p['player']] for q in s['planets']) >= settlements for s in g['systems']) >= systems
                    assert met == p['objectiveMet']
                if p['objective'] in ['economical','sprawling']:
                    ships = sum(s['ships'][p['player']] for s in g['systems'])
                    target = fleet_target(p['objective'], r['c']['count'])
                    met = ships <= target if p['objective'] == 'economical' else ships >= target
                    assert met == p['objectiveMet'], (study,p['objective'],r['c']['id'])
                if p['objective'] == 'wealthy':
                    assert (g['players'][p['player']]['credits'] >= wealthy_target(r['c']['count'])) == p['objectiveMet'], (study, r['c']['id'])
                names = [objective_names[p['objective']], animal_names[p['animal']], tribe_names[p['objective'], p['animal']]]
                for dimension, name in zip(stats, names):
                    t = stats[dimension][name, r['c']['count']]
                    t['n'] += 1
                    t['wins'] += int(win)
                    t['met'] += int(p['objectiveMet'])
                    t['share'] += share
    assert len(seen) == 1440
    source = {'study': study, 'application': summary['application'],
              'games_sha256': hashlib.sha256((root / 'games.jsonl.gz').read_bytes()).hexdigest()}
    sources.append(source)
    h = {'study': study, 'application': summary['application'],
         'fertile_settlements_per_system': settlements, 'fertile_systems': systems}
    d_values = defaultdict(list)
    for n in range(2, 8):
        c = {'study': study, 'application': summary['application'], 'players': n}
        for dimension, values in stats.items():
            entries = [v for (name, count), v in values.items() if count == n]
            assert len(entries) == (144 if dimension == 'Tribes' else 12)
            assert len({v['n'] for v in entries}) == 1
            assert sum(v['share'] for v in entries) == Fraction(sum(v['n'] for v in entries), n)
            measure = sum(abs(v['share'] / v['n'] * n - 1) for v in entries) / len(entries) * 100
            c[dimension.lower() + '_deviation_pct'] = float(measure)
            d_values[dimension].append(measure)
        c['combined_deviation_pct'] = (c['objectives_deviation_pct'] + c['animals_deviation_pct']) / 2
        by_count.append(c)
        t = stats['Objectives']['Fertile', n]
        fertile.append({'study': study, 'application': summary['application'], 'players': n,
                        'settlements_per_system': settlements, 'systems_required': systems,
                        'appearances': t['n'], 'winning_players': t['wins'], 'objective_completed': t['met'],
                        'win_rate_pct': 100 * t['wins'] / t['n'],
                        'win_share_pct': float(t['share'] / t['n'] * 100),
                        'equal_win_share_pct': 100 / n,
                        'objective_completion_pct': 100 * t['met'] / t['n']})
        t = stats['Objectives']['Wealthy',n]
        wealthy.append({'study':study,'application':summary['application'],'players':n,
                       'credits_required':wealthy_target(n),'appearances':t['n'],
                       'winning_players':t['wins'],'objective_completed':t['met'],
                       'win_rate_pct':100*t['wins']/t['n'],
                       'win_share_pct':float(t['share']/t['n']*100),
                       'equal_win_share_pct':100/n,
                       'objective_completion_pct':100*t['met']/t['n']})
        for objective in ['Economical','Sprawling']:
            t = stats['Objectives'][objective,n]
            fleet.append({'study':study,'application':summary['application'],'objective':objective,
                          'players':n,'ships_threshold':fleet_target(objective.lower(),n),
                          'comparison':'at most' if objective=='Economical' else 'at least',
                          'appearances':t['n'],'winning_players':t['wins'],'objective_completed':t['met'],
                          'win_rate_pct':100*t['wins']/t['n'],'win_share_pct':float(t['share']/t['n']*100),
                          'equal_win_share_pct':100/n,'objective_completion_pct':100*t['met']/t['n']})
    for dimension, values in d_values.items():
        h[dimension.lower() + '_deviation_pct'] = float(sum(values) / 6)
    h['combined_deviation_pct'] = (h['objectives_deviation_pct'] + h['animals_deviation_pct']) / 2
    f_cells = [v for (name, n), v in stats['Objectives'].items() if name == 'Fertile']
    h['fertile_deviation_pct'] = float(sum(abs(stats['Objectives']['Fertile', n]['share'] / stats['Objectives']['Fertile', n]['n'] * n - 1) for n in range(2, 8)) / 6 * 100)
    h['fertile_completion_pct'] = 100 * sum(v['met'] for v in f_cells) / sum(v['n'] for v in f_cells)
    for objective in ['Economical','Sprawling']:
        entries = [v for (name,n),v in stats['Objectives'].items() if name==objective]
        h[objective.lower()+'_completion_pct'] = 100*sum(v['met'] for v in entries)/sum(v['n'] for v in entries)
        h[objective.lower()+'_deviation_pct'] = float(sum(abs(stats['Objectives'][objective,n]['share']/stats['Objectives'][objective,n]['n']*n-1) for n in range(2,8))/6*100)
    for dimension, name in [('Objectives','Wealthy'),('Animals','Elephants')]:
        h[name.lower()+'_deviation_pct'] = float(sum(abs(stats[dimension][name,n]['share']/stats[dimension][name,n]['n']*n-1) for n in range(2,8))/6*100)
    cells=[v for (name,n),v in stats['Objectives'].items() if name=='Wealthy']
    h['wealthy_completion_pct']=100*sum(v['met'] for v in cells)/sum(v['n'] for v in cells)
    history.append(h)
    if study == current_id:
        latest = stats

rankings = []
for dimension in ['Objectives', 'Animals']:
    rows, exact = [], {}
    for name in sorted({name for name, n in latest[dimension]}):
        row = {'dimension': dimension, 'name': name, 'appearances': 0}
        scores = []
        for n in range(2, 8):
            t = latest[dimension][name, n]
            share = t['share'] / t['n']
            scores.append(share * n - 1)
            row['appearances'] += t['n']
            row[f'{n}p_appearances'] = t['n']
            row[f'{n}p_win_share_pct'] = float(share * 100)
            row[f'{n}p_win_rate_pct'] = 100 * t['wins'] / t['n']
            row[f'{n}p_objective_completion_pct'] = 100 * t['met'] / t['n']
        exact[name] = sum(scores) / 6 * 100
        row['relative_to_expected_pct'] = float(exact[name])
        row['score_fraction'] = str(exact[name])
        rows.append(row)
    assert len(rows) == 12 and sum(exact.values()) == 0
    rows.sort(key=lambda r: (-exact[r['name']], r['name']))
    for i, row in enumerate(rows):
        row['rank'] = rows[i-1]['rank'] if i and exact[row['name']] == exact[rows[i-1]['name']] else i+1
    rankings.extend(rows)

best = {metric: min(history, key=lambda r: r[metric])['application']
        for metric in ['objectives_deviation_pct', 'animals_deviation_pct', 'combined_deviation_pct', 'tribes_deviation_pct', 'fertile_deviation_pct']}
latest_history = history[-1]
previous_history = history[-2]
previous_fertile_best = min(history[:-1], key=lambda r: r['fertile_deviation_pct'])
interpretation = [
    (f"The current build has the lowest observed combined Objective/Animal dispersion of all {len(history)} completed cohorts."
     if best['combined_deviation_pct'] == latest_history['application']
     else f"The current build does not have the lowest combined dispersion; the best observed build is {best['combined_deviation_pct']}."),
    f"Combined dispersion changed from {previous_history['combined_deviation_pct']:.2f}% in the previous tested cohort to {latest_history['combined_deviation_pct']:.2f}%. The paired uncertainty interval in comparison.md is needed before treating that observed change as reliable.",
    f"For all 144 Tribe combinations, the best observed build is {best['tribes_deviation_pct']}; current dispersion is {latest_history['tribes_deviation_pct']:.2f}%. The individual-combination measure is secondary and noisy because of the small per-cell samples.",
    f"Fertile alone has current relative absolute deviation {latest_history['fertile_deviation_pct']:.2f}%, compared with the previous best {previous_fertile_best['fertile_deviation_pct']:.2f}% in {previous_fertile_best['application']}. Balance compares absolute gaps at each count, so opposite signed gaps cannot cancel.",
    f"Fertile completion across all 456 appearances changed from {previous_history['fertile_completion_pct']:.1f}% to {latest_history['fertile_completion_pct']:.1f}%. The player-count table below shows how that differs across board sizes.",
]
if int(current_id.split('-')[-1]) == 6:
    for objective in ['Sprawling','Economical']:
        key=objective.lower()
        interpretation.insert(0,f"{objective}: Objective completion changed from {previous_history[key+'_completion_pct']:.1f}% to {latest_history[key+'_completion_pct']:.1f}% across 456 appearances. Its mean absolute relative win-share deviation changed from {previous_history[key+'_deviation_pct']:.2f}% to {latest_history[key+'_deviation_pct']:.2f}%. See the player-count table; lower deviation is closer to equal, while a higher completion rate alone does not establish better balance.")
    if all(latest_history[k+'_deviation_pct'] < previous_history[k+'_deviation_pct'] for k in ['economical','sprawling']):
        direction='rose' if latest_history['combined_deviation_pct']>previous_history['combined_deviation_pct'] else 'fell'
        interpretation.insert(0,f"Both revised Objectives moved closer to equal chance on their individual observed balance measures. Overall combined imbalance {direction} from {previous_history['combined_deviation_pct']:.2f}% to {latest_history['combined_deviation_pct']:.2f}%, because the other cards' relative performance also changed. The card changes were tested together; the paired uncertainty intervals remain essential.")
if int(current_id.split('-')[-1]) >= 7:
    interpretation.insert(0,f"Wealthy: completion changed from {previous_history['wealthy_completion_pct']:.1f}% to {latest_history['wealthy_completion_pct']:.1f}%; its mean absolute relative win-share gap changed from {previous_history['wealthy_deviation_pct']:.2f}% to {latest_history['wealthy_deviation_pct']:.2f}%. Elephants’ corresponding gap changed from {previous_history['elephants_deviation_pct']:.2f}% to {latest_history['elephants_deviation_pct']:.2f}%. Lower gap means closer to equal; completion alone does not establish balance.")
if int(current_id.split('-')[-1]) >= 8:
    interpretation.insert(0,'Expansion.13 restores Migration opt-out, but the unchanged Ultron policy never chooses it. Its 1,440 games exactly repeat expansion.12 outcomes. This verifies the final build under that policy; it does not measure opt-out strength or add independent balance evidence. The preceding expansion.12 study contains the Wealthy/Migration comparison against expansion.11.')
result = {'application': history[-1]['application'], 'source_cohorts': sources,
          'method': 'Mean absolute relative difference from 1/player-count, with equal weight for every card and six player counts. Combined gives Objective and Animal dispersion equal weight, as predeclared. Tribe-combination dispersion is secondary.',
          'ranking_method': 'Mean signed relative win-share difference from 1/player-count across six equally weighted counts; split tied victories equally.',
          'best_observed': best, 'interpretation': interpretation, 'history': history, 'by_count': by_count, 'fertile': fertile, 'fleet_objectives':fleet, 'wealthy':wealthy, 'rankings': rankings,
          'limitations': ['One Ultron policy, controlled deals and 5–8 appearances per Tribe/count cell; observed rankings are preliminary.',
                          ('Expansion.13 restores Migration opt-out with unchanged Ultron decisions. All 1,440 games repeat expansion.12 outcomes and do not add independent balance evidence or measure the strategic opt-out, which this policy never chooses.' if int(current_id.split('-')[-1])>=8 else 'The current-vs-expansion.11 comparison changes Wealthy and Elephants’ Migration together, with existing-policy support for the corrected power. It does not isolate a causal effect for either card.' if int(current_id.split('-')[-1])>=7 else 'Earlier cohorts changed other cards and Lions choices; the current-vs-expansion.10 comparison changes Economical and Sprawling together, with threshold-aware existing Ultron heuristics. It does not isolate a causal effect for either card.' if int(current_id.split('-')[-1])>=6 else 'Earlier cohorts changed other cards and Lions choices; only the current-vs-expansion.8 comparison changes Fertile alone with threshold-aware existing heuristics.'),
                          'Expansion.9 had no full balance study and is not presented as another tested cohort.',
                          'Same controlled schedule across cohorts, not independent random repetitions. Combined and 144-Tribe criteria were declared before this study ran.',
                          'Raw win rate counts sole or joint victory; balance and rankings use fractional win share so equal chance is 1/player-count.']}
out.mkdir(parents=True, exist_ok=True)
(out / 'history-comparison.json').write_text(json.dumps(result, indent=2) + '\n')
def write_csv(name, rows):
    with (out / name).open('w', newline='') as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)
for name, rows in [('balance-history.csv', history), ('balance-history-by-count.csv', by_count),
                   ('fertile-history.csv', fertile), ('fleet-objectives-history.csv',fleet), ('wealthy-history.csv',wealthy), ('card-rankings.csv', rankings)]:
    write_csv(name, rows)
lines = ['# All completed Tribe studies: balance and card rankings', '',
         'Lower deviation means closer to equal win shares. Objectives and Animals are compared separately; Combined is their equal-weight mean. Tribes measures all 144 combinations and is noisier because each cell has only 5–8 appearances.', '',
         *[text for sentence in interpretation for text in [sentence, '']],
         '| Build | Fertile requirement | Objectives | Animals | Combined | Tribes | Fertile alone |',
         '| --- | --- | ---: | ---: | ---: | ---: | ---: |']
for h in history:
    lines.append(f"| {h['application']} | {h['fertile_settlements_per_system']} in each of {h['fertile_systems']} systems | " + ' | '.join(f"{h[k]:.2f}%" for k in ['objectives_deviation_pct','animals_deviation_pct','combined_deviation_pct','tribes_deviation_pct','fertile_deviation_pct']) + ' |')
lines += ['', 'Best observed build by measure: ' + '; '.join(f'{k}: {v}' for k,v in best.items()) + '.', '',
          'The paired bootstrap intervals for the current-vs-previous-tested-cohort change are in comparison.md. Historical minimum values and rankings do not establish optimal human balance.', '',
          '## Fertile win share / Objective completion by player count', '',
          '| Build | 2 players | 3 players | 4 players | 5 players | 6 players | 7 players |',
          '| --- | ---: | ---: | ---: | ---: | ---: | ---: |']
for h in history:
    rows = [r for r in fertile if r['study'] == h['study']]
    lines.append('| '+h['application']+' | '+' | '.join(f"{r['win_share_pct']:.1f}% / {r['objective_completion_pct']:.1f}%" for r in rows)+' |')
for objective in ['Economical','Sprawling']:
    lines += ['',f'## {objective}: win share / Objective completion by player count','',
              'Expansion.11 uses eight Ships at every count. Prior Economical used six at 2–3 players and eight at 4–7; prior Sprawling used seven at 2–3 and ten at 4–7, except expansion.5 used ten at three players. Exactly eight satisfies either current Objective.','',
              '| Build | 2 players | 3 players | 4 players | 5 players | 6 players | 7 players |',
              '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |']
    for h in history:
        rows=[r for r in fleet if r['study']==h['study'] and r['objective']==objective]
        lines.append('| '+h['application']+' | '+' | '.join(f"{r['win_share_pct']:.1f}% / {r['objective_completion_pct']:.1f}%" for r in rows)+' |')
lines += ['', '## Wealthy: win share / Objective completion by player count', '',
          'Expansion.12 requires six Credits at all counts; expansion.6–11 required seven. Expansion.5 required ten in two-player games and six at three or more. Each outcome is checked under its recorded rule.', '',
          '| Build | 2 players | 3 players | 4 players | 5 players | 6 players | 7 players |',
          '| --- | ---: | ---: | ---: | ---: | ---: | ---: |']
for h in history:
    rows=[r for r in wealthy if r['study']==h['study']]
    lines.append('| '+h['application']+' | '+' | '.join(f"{r['win_share_pct']:.1f}% / {r['objective_completion_pct']:.1f}%" for r in rows)+' |')
for dimension in ['Objectives','Animals']:
    lines += ['', '## '+dimension+' ranked against expectation', '',
              '+50% means 1.5 times the expected win share; −50% means half. Equal exact scores share a rank.', '',
              '| Rank | Card | Above/below expected |', '| ---: | --- | ---: |']
    lines += [f"| {r['rank']} | {r['name']} | {r['relative_to_expected_pct']:+.2f}% |" for r in rankings if r['dimension']==dimension]
lines += ['', '## Limits and reproduction', ''] + ['- '+s for s in result['limitations']]
lines += ['', f'Reproduce with `python scripts/card-balance-history.py catalog/expansion/{current_id}`. Exact winner fractions, historical Fertile/Economical/Sprawling/Wealthy success counts and all card sample sizes are checked against the original final boards. No scheduled result is removed or rescored under a newer rule. Source corpus hashes appear in history-comparison.json.', '']
(out / 'history-comparison.md').write_text('\n'.join(lines))
body, in_table = [], False
for line in lines:
    if line.startswith('|'):
        cells = [c.strip() for c in line.strip('|').split('|')]
        if all(c in ['---', '---:'] for c in cells):
            continue
        if not in_table:
            body.append('<div class="wrap"><table>')
            in_table = True
        body.append('<tr>' + ''.join('<td>' + html.escape(c) + '</td>' for c in cells) + '</tr>')
    else:
        if in_table:
            body.append('</table></div>')
            in_table = False
        if line.startswith('# '):
            body.append('<h1>' + html.escape(line[2:]) + '</h1>')
        elif line.startswith('## '):
            body.append('<h2>' + html.escape(line[3:]) + '</h2>')
        elif line:
            body.append('<p>' + html.escape(line) + '</p>')
if in_table:
    body.append('</table></div>')
(out / 'history-comparison.html').write_text('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; connect-src \'none\'"><title>Space Force card history and rankings</title><style>body{font:16px system-ui;color:#172331;background:#f7f8fa;max-width:1400px;margin:24px auto;padding:0 20px}p{line-height:1.55;max-width:1100px}.wrap{overflow:auto;margin:16px 0;background:white}table{border-collapse:collapse;font-size:14px;width:100%}td{padding:9px;border:1px solid #cbd3dd;white-space:nowrap}tr:first-child{font-weight:bold;background:#e7edf3}a{color:#064f9b}</style><p><a href="report.html">All 144 Tribes</a> · <a href="comparison.html">Matched comparison</a> · <a href="card-rankings.csv">Rankings CSV</a> · <a href="fertile-history.csv">Fertile history CSV</a></p>' + ''.join(body) + '</html>')
print(json.dumps({'cohorts': len(history), 'best_observed': best, 'history': history}, indent=2))
