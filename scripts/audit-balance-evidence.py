"""Audit retained test evidence without rerunning games or changing their rules."""
import argparse
from collections import Counter, defaultdict
from fractions import Fraction
from hashlib import sha256
from pathlib import Path
import csv
import gzip
import json
import re
import statistics
from zipfile import ZipFile

parser = argparse.ArgumentParser()
parser.add_argument('--expansion-root', type=Path, required=True)
parser.add_argument('--base-root', type=Path, default=Path('work/computer-mix-4.1.0'))
parser.add_argument('--output', type=Path, required=True)
parser.add_argument('--local-supplement', type=Path)
parser.add_argument('--ci-artifacts', type=Path)
parser.add_argument('--ci-outcomes', type=Path)
args = parser.parse_args()
out = args.output
out.mkdir(parents=True, exist_ok=True)


def save(name, value):
    (out / name).write_text(json.dumps(value, indent=2) + '\n')


def table(name, rows):
    with (out / name).open('w', newline='') as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0]), lineterminator='\n')
        writer.writeheader()
        writer.writerows(rows)


studies = ['ultron-2', *[f'cards-{n}' for n in range(2, 9)]]
catalog = args.expansion_root / 'catalog/expansion'
canonical, all_games = defaultdict(Counter), defaultdict(Counter)
seen, source_counts, skipped, duplicates = set(), Counter(), Counter(), Counter()
sources = []
supplement = []
ci_outcomes = []


def provenance(path):
    return {'source': str(path.relative_to(args.expansion_root)),
            'sha256': sha256(path.read_bytes()).hexdigest()}


def add(record, source, full_study=False):
    game = record.get('final', record.get('game'))
    result = record.get('result', {})
    compact = record.get('compact_outcome')
    if compact:
        assert len(compact['players']) == compact['count']
        game = {'phase':'finished', 'config':{'edition':'expansion'},
                'winners':compact['winners'],
                'players':[{'id':p['player'], 'tribe':{'objective':p['objective'], 'animal':p['animal']}}
                           for p in compact['players']]}
        result = {'players':compact['players']}
    if not game or game.get('phase') != 'finished':
        skipped[source] += 1
        return
    assert game.get('winners'), source
    assert game['config'].get('edition') == 'expansion', source
    n = len(game['players'])
    # A rerun/copy of exactly the same state and controller evidence is one record.
    final_digest = compact['final_sha256'] if compact else sha256(json.dumps(game, sort_keys=True, separators=(',', ':')).encode()).hexdigest()
    identity = (final_digest, json.dumps(record.get('sourceHashes', {}), sort_keys=True),
                json.dumps(record.get('policies', []), sort_keys=True))
    if identity in seen:
        duplicates[source] += 1
        return
    seen.add(identity)
    source_counts[source] += 1
    if source.startswith('local/'):
        supplement.append({'source': source, 'record': record})
    if source.startswith('ci/'):
        ci_outcomes.append({'source':source, 'record':{
            'sourceHashes':record.get('sourceHashes', {}), 'policies':record.get('policies', []),
            'compact_outcome':{'case':compact.get('case') if compact else record.get('c', {}).get('id'),
                               'final_sha256':final_digest, 'count':n, 'winners':game['winners'],
                               'players':[{'player':p['id'], 'objective':p['tribe']['objective'],
                                           'animal':p['tribe']['animal'], 'win':p['id'] in game['winners']}
                                          for p in game['players']]}}})
    result_players = {p['player']: p for p in result.get('players', [])}
    for p in game['players']:
        objective, animal = p['tribe']['objective'], p['tribe']['animal']
        key = (n, objective, animal)
        win = p['id'] in game['winners']
        if p['id'] in result_players:
            assert result_players[p['id']]['win'] == win, source
            assert result_players[p['id']]['objective'] == objective, source
            assert result_players[p['id']]['animal'] == animal, source
        for totals in ([canonical, all_games] if full_study else [all_games]):
            totals[key]['appearances'] += 1
            totals[key]['wins'] += int(win)
            totals[key]['win_share'] += Fraction(1, len(game['winners'])) if win else Fraction(0)


for study in studies:
    path = catalog / study / 'games.jsonl.gz'
    sources.append(provenance(path))
    with gzip.open(path, 'rt') as stream:
        for line in stream:
            add(json.loads(line), study, True)
    assert source_counts[study] == 1440, study
    expected = {(int(r['players']), r['objective'].lower(), r['animal'].lower()): r
                for r in csv.DictReader((path.parent / 'tribe-win-rates.csv').open())}
    # Validate the corpus against the published table separately for each study.
    observed = defaultdict(Counter)
    with gzip.open(path, 'rt') as stream:
        for line in stream:
            r = json.loads(line)
            for p in r['result']['players']:
                t = observed[(r['c']['count'], p['objective'], p['animal'])]
                t['n'] += 1
                t['wins'] += int(p['win'])
    for key, row in expected.items():
        assert observed[key]['n'] == int(row['appearances'])
        assert observed[key]['wins'] == int(row['sole_wins']) + int(row['shared_wins'])

for name in ['ultron-2/strength-games.jsonl.gz', 'ultron-2-development/local-development-games.jsonl.gz']:
    path = catalog / name
    sources.append(provenance(path))
    with gzip.open(path, 'rt') as stream:
        for line in stream:
            r = json.loads(line)
            if 'record' in r:
                add(r['record'], f"development/{r['development_group']}")
            else:
                add(r, name)

path = catalog / 'ultron-1-comparison.json.gz'
sources.append(provenance(path))
for record in json.loads(gzip.decompress(path.read_bytes()))['records']:
    add(record, 'ultron-1-comparison')

# Original local prototypes include a partial early balance sweep that was never
# published as a complete study. Check it as extra evidence, not as a ninth sweep.
if args.local_supplement:
    with gzip.open(args.local_supplement, 'rt') as stream:
        for line in stream:
            item = json.loads(line)
            add(item['record'], item['source'])
for path in sorted((args.expansion_root / 'work/ultron2').rglob('*.json.gz')):
    if 'remote-final' in path.parts:
        continue  # Exact copies of the published balance/strength archives above.
    record = json.loads(gzip.decompress(path.read_bytes()))
    if isinstance(record, dict):
        add(record, 'local/' + path.parent.name)

supplement_path = out / 'expansion-local-supplement.jsonl.gz'
with supplement_path.open('wb') as raw:
    with gzip.GzipFile(fileobj=raw, mode='wb', mtime=0) as archive:
        for item in supplement:
            archive.write((json.dumps(item, separators=(',', ':')) + '\n').encode())
sources.append({'source': supplement_path.name, 'records': len(supplement),
                'sha256': sha256(supplement_path.read_bytes()).hexdigest()})

# Include completed games from the two interrupted preliminary CI campaigns.
# Keep compact verified outcomes in the report; original full ZIPs remain indexed.
if args.ci_outcomes:
    with gzip.open(args.ci_outcomes, 'rt') as stream:
        for line in stream:
            item = json.loads(line)
            add(item['record'], item['source'])
if args.ci_artifacts:
    manifest = json.loads((args.ci_artifacts / 'manifest.json').read_text())
    for item in manifest:
        path = args.ci_artifacts / f"{item['run_id']}-{item['artifact_id']}.zip"
        assert 'sha256:' + sha256(path.read_bytes()).hexdigest() == item['digest']
        sources.append({k:v for k,v in item.items() if k != 'url'})
        with ZipFile(path) as archive:
            assert archive.testzip() is None
            for name in archive.namelist():
                if name.endswith('.json.gz'):
                    add(json.loads(gzip.decompress(archive.read(name))), f"ci/{item['run_id']}")
    (out / 'early-ci-artifacts-manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')
ci_path = out / 'expansion-ci-outcomes.jsonl.gz'
with ci_path.open('wb') as raw:
    with gzip.GzipFile(fileobj=raw, mode='wb', mtime=0) as archive:
        for item in ci_outcomes:
            archive.write((json.dumps(item, separators=(',', ':')) + '\n').encode())
sources.append({'source':ci_path.name, 'records':len(ci_outcomes),
                'sha256':sha256(ci_path.read_bytes()).hexdigest()})

# The first rules/replay smoke campaign retains results rather than full boards.
smoke_path = catalog / 'playtest-3.0.0-expansion.1.json'
sources.append(provenance(smoke_path))
smoke = json.loads(smoke_path.read_text())['records']
for r in smoke:
    n = r['count']
    assert r['winners'] and len(r['tribes']) == n and len(r['scores']) == n
    source_counts['initial-rules-smoke/results-only'] += 1
    for i, tribe in enumerate(r['tribes']):
        key = (n, tribe['objective'], tribe['animal'])
        all_games[key]['appearances'] += 1
        all_games[key]['wins'] += int(i in r['winners'])
        all_games[key]['win_share'] += Fraction(1, len(r['winners'])) if i in r['winners'] else Fraction(0)


def extremes(totals):
    rows = []
    for (n, objective, animal), t in sorted(totals.items()):
        rows.append({'players': n, 'tribe': objective.title() + ' ' + animal.title(),
                     'appearances': t['appearances'], 'wins_including_shared': t['wins'],
                     'win_share': float(t['win_share']),
                     'never_won': t['wins'] == 0, 'always_won': t['wins'] == t['appearances']})
    assert len(rows) == 864
    return rows


canonical_rows, all_rows = extremes(canonical), extremes(all_games)
table('expansion-complete-studies.csv', canonical_rows)
table('expansion-all-retained.csv', all_rows)
expansion = {'complete_studies': studies, 'complete_study_games': 11520,
             'unique_full_state_records': len(seen), 'results_only_smoke_games': len(smoke),
             'source_counts': source_counts, 'duplicate_records_ignored': duplicates,
             'unfinished_or_missing_final_ignored': skipped, 'sources': sources,
             'complete_study_extremes': [r for r in canonical_rows if r['never_won'] or r['always_won']],
             'all_retained_extremes': [r for r in all_rows if r['never_won'] or r['always_won']]}
save('expansion-summary.json', expansion)
print('EXPANSION', json.dumps({k:v for k,v in expansion.items() if k not in ['sources','complete_study_extremes']}), flush=True)

base_games, players = [], []
for path in sorted(args.base_root.glob('[2-7]-???.json.gz')):
    r = json.loads(gzip.decompress(path.read_bytes()))
    g, case = r['game'], r['scenario']
    n = case['players']
    assert g['phase'] == 'finished' and n == len(g['players'])
    assert g['config']['edition'] == 'base' and g['config']['actionMode'] == 'normal'
    assert g['config']['homeSystems'] == 'normal' and g['config']['techPreset'] == 'random'
    assert g['config']['events'] == 'full'
    base_games.append(r)
    for p, score in zip(g['players'], g['scores']):
        id = p['id']
        home = next(s for s in g['systems'] if s['id'] == p['home'])
        shared = sum(q['owners'][id] > 0 and sum(v > 0 for v in q['owners']) >= 2
                     for s in g['systems'] for q in s['planets'])
        row = {'game': case['id'], 'players': n, 'player': id,
               'controller': {'easier':'HAL','harder':'Skynet','ultron':'Ultron'}[case['controllers'][id]],
               'win_share': 1 / len(g['winners']) if id in g['winners'] else 0,
               'score': score['total'], 'planet_points': score['planets'],
               'patrol_points': score['systems'], 'tech_points': score['techs'],
               'credits': p['credits'], 'reserve': p['reserve'],
               'ships': sum(s['ships'][id] for s in g['systems']),
               'settlements': sum(q['owners'][id] for s in g['systems'] for q in s['planets']),
               'shared_planets': shared, 'home': home['template'], 'techs': p['techs'],
               'score_margin': score['total'] - max(s['total'] for s in g['scores'] if s['player'] != id),
               'rounds': g['roundLimit']}
        players.append(row)
assert len(base_games) == 600 and len(players) == 2700


def mean(rows, key):
    return statistics.mean(r[key] for r in rows)


group_rates = {(n, t): mean([r for r in players if r['players'] == n and r['controller'] == t], 'win_share')
               for n in range(2, 8) for t in ['HAL','Skynet','Ultron']}
for p in players:
    p['win_residual'] = p['win_share'] - group_rates[p['players'], p['controller']]

count_rows, seat_rows = [], []
for n in range(2, 8):
    rows = [p for p in players if p['players'] == n]
    count_rows.append({'players': n, 'games': 100, 'seats': len(rows),
                       **{f'mean_{key}': mean(rows,key) for key in
                          ['score','planet_points','patrol_points','tech_points','credits','reserve','ships','settlements','shared_planets']},
                       'empty_reserve_pct': 100*sum(p['reserve']==0 for p in rows)/len(rows),
                       'median_credits': statistics.median(p['credits'] for p in rows),
                       'score_tied_games': sum(sum(s['total']==max(t['total'] for t in r['game']['scores']) for s in r['game']['scores'])>1 for r in base_games if r['scenario']['players']==n),
                       'mean_winning_margin': statistics.mean(sorted((s['total'] for s in r['game']['scores']),reverse=True)[0]-sorted((s['total'] for s in r['game']['scores']),reverse=True)[1] for r in base_games if r['scenario']['players']==n)})
    for seat in range(n):
        selected=[p for p in rows if p['player']==seat]
        seat_rows.append({'players':n,'starting_seat':seat+1,'appearances':len(selected),
                          'wins_ties_split':sum(p['win_share'] for p in selected),
                          'mean_score':mean(selected,'score'),
                          'controller_adjusted_excess_pp':100*mean(selected,'win_residual')})
table('base-by-player-count.csv', count_rows)
table('base-by-starting-seat.csv', seat_rows)
card_data = json.loads(Path('src/cards-data.json').read_text())['techs']
cards = [c['id'] for c in card_data]
card_names = {c['title']: c['id'] for c in card_data}
acquired, purchases = defaultdict(set), Counter()
for record in base_games:
    for entry in record['game']['log']:
        match = re.match(r'^Bought (.+) for (\d+) Credits\.', entry['text'])
        if match:
            tech = card_names[match[1]]
            acquired[record['scenario']['id'], entry['player']].add(tech)
            purchases[tech] += 1
tech_rows=[]
for tech in cards:
    rows=[p for p in players if tech in p['techs']]
    offered = [r for r in base_games if tech in r['game']['market']]
    offered_seats = sum(r['scenario']['players'] for r in offered)
    tech_rows.append({'tech':tech, 'owners':len(rows), 'win_rate_pct':100*mean(rows,'win_share') if rows else None,
                      'mean_score':mean(rows,'score') if rows else None,
                      'games_ever_displayed':len(offered), 'seats_ever_offered':offered_seats,
                      'players_who_acquired':sum(tech in owned for owned in acquired.values()),
                      'acquisitions':purchases[tech],
                      'controller_count_adjusted_excess_pp':100*mean(rows,'win_residual') if rows else None})
table('base-tech-associations.csv',sorted(tech_rows,key=lambda r:-(r['controller_count_adjusted_excess_pp'] or 0)))
home_rows=[]
for n in range(2,8):
    for home in sorted({p['home'] for p in players if p['players']==n}):
        rows=[p for p in players if p['players']==n and p['home']==home]
        home_rows.append({'players':n,'home':home,'appearances':len(rows),
                          'win_rate_pct':100*mean(rows,'win_share'), 'mean_score':mean(rows,'score'),
                          'controller_adjusted_excess_pp':100*mean(rows,'win_residual')})
table('base-home-associations.csv',home_rows)
event_groups=defaultdict(list)
event_offers=Counter()
for r in base_games:
    lookup={p['player']:p for p in players if p['game']==r['scenario']['id']}
    for selection in r['game']['eventSelections']:
        event_offers.update(selection['candidates'])
        owner=lookup[selection['owner']]
        event_groups[selection['selected']].append({**owner,'paid_bid':selection['bids'][selection['owner']]})
event_rows=[]
for card in json.loads(Path('src/cards-data.json').read_text())['events']:
    event=card['id']; rows=event_groups[event]
    event_rows.append({'event':event,'candidate_appearances':event_offers[event],
                       'selections':len(rows),
                       'selection_rate_when_offered_pct':100*len(rows)/event_offers[event] if event_offers[event] else None,
                       'mean_paid_bid':mean(rows,'paid_bid') if rows else None,
                       'selector_win_rate_pct':100*mean(rows,'win_share') if rows else None,
                       'controller_count_adjusted_excess_pp':100*mean(rows,'win_residual') if rows else None})
table('base-event-associations.csv',sorted(event_rows,key=lambda r:-(r['controller_count_adjusted_excess_pp'] or 0)))
table('base-player-results.csv',[{**p,'techs':';'.join(p['techs'])} for p in players])
base={'games':600,'players':2700,'by_count':count_rows,'by_seat':seat_rows,
      'techs':tech_rows,'homes':home_rows,'events':event_rows,
      'interpretation':'Observational associations, not causal estimates. AI/card selection, correlated players within games, and matched/reused expansion setups limit balance conclusions. Residuals subtract the same controller/player-count average, which reduces but does not remove confounding.'}
save('base-summary.json',base)
print('BASE',json.dumps({'by_count':count_rows,'top_techs':sorted(tech_rows,key=lambda r:-(r['controller_count_adjusted_excess_pp'] or 0))[:8]}),flush=True)
