"""Audit Elephants' Migration choices from complete self-play command journals."""
from collections import Counter
from pathlib import Path
import csv
import gzip
import json
import sys

root = Path(sys.argv[1] if len(sys.argv) > 1 else 'catalog/expansion/cards-8')
spec = json.loads(gzip.decompress((root / 'manifest.json.gz').read_bytes()))
baseline = root.parent / spec['previous_study']
if not (baseline / 'games.jsonl.gz').exists():
    baseline = root / 'baseline'
rows, details = [], []
for cohort in [baseline, root]:
    summary = json.loads((cohort / 'summary.json').read_text())
    stats = {n: Counter() for n in range(2, 8)}
    seen = set()
    with gzip.open(cohort / 'games.jsonl.gz', 'rt') as f:
        for line in f:
            r = json.loads(line)
            current = r['final']['content'] in ['tribes-objectives-powers-8','tribes-objectives-powers-9']
            assert r['c']['id'] not in seen
            seen.add(r['c']['id'])
            elephant = next((i for i, t in enumerate(r['c']['deal']) if t['animal'] == 'elephants'), None)
            if elephant is None:
                continue
            s = stats[r['c']['count']]
            s['elephant_appearances'] += 1
            commands = r['commands']
            selected = [i for i, c in enumerate(commands) if c['command'].get('event') == 'event.migration' and c['command']['type'] == 'selectEvent']
            assert len(selected) <= 1
            if not selected:
                continue
            s['migration_selected_games'] += 1
            start = selected[0]
            end = next((i for i in range(start + 1, len(commands)) if commands[i]['command']['type'] == 'selectEvent'), len(commands))
            segment = commands[start + 1:end]
            choices = [c['command'] for c in segment if c['actor'] == elephant and c['command']['type'] == 'animal' and 'mode' in c['command']]
            assert len(choices) <= 1
            selector = commands[start]['actor']
            mode = choices[0]['mode'] if choices else 'no-decision'
            s['power_decisions_offered'] += bool(choices)
            s['power_declined'] += mode == 'normal'
            s['no_power_decision'] += not choices
            s['power_uses'] += mode in ['apply', 'ignore']
            s['duplicate_uses'] += mode == 'apply'
            s['immunity_uses'] += mode == 'ignore'
            s['duplicate_as_selector'] += mode == 'apply' and selector == elephant
            s['duplicate_as_nonselector'] += mode == 'apply' and selector != elephant
            resolutions = [c for c in segment if c['command']['type'] == 'eventChoice']
            expected = [selector]
            if mode == 'ignore':
                expected = [selector] if current else [] if selector == elephant else [selector]
            elif mode == 'apply' and (selector != elephant or current):
                expected.append(elephant)
            # Ragnarök can repeat an Event phase without advancing the first
            # player. The recorded commands determine authoritative ordering;
            # verify counts/actors rather than infer order from final state.
            assert Counter(c['actor'] for c in resolutions) == Counter(expected), (r['c']['id'], mode, selector)
            own_resolutions = [c['command'] for c in resolutions if c['actor'] == elephant]
            copy_index = 1 if selector == elephant and current else 0
            copied = own_resolutions[copy_index] if mode == 'apply' and len(own_resolutions) > copy_index else None
            applied = bool(copied and not copied.get('skip'))
            if applied:
                assert len(copied['systems']) == len(set(copied['systems'])) == 2
                assert all(any(t['id'] == system and t['revealed'] for t in r['final']['systems']) for system in copied['systems'])
            s['extra_redistributions_applied'] += applied
            s['extra_redistributions_declined_after_use'] += bool(copied and copied.get('skip'))
            if r['final']['content'] == 'tribes-objectives-powers-8':
                assert mode != 'ignore'
            details.append({'application': summary['application'], 'game': r['c']['id'],
                            'players': r['c']['count'], 'elephant_player': elephant,
                            'selector': selector, 'decision': mode,
                            'migration_resolution_actors': [c['actor'] for c in resolutions],
                            'extra_redistribution_applied': applied,
                            'extra_systems': copied.get('systems', []) if copied else []})
    assert len(seen) == 1440
    keys = ['elephant_appearances', 'migration_selected_games', 'power_decisions_offered',
            'no_power_decision', 'power_declined', 'power_uses', 'duplicate_uses',
            'immunity_uses', 'duplicate_as_selector', 'duplicate_as_nonselector',
            'extra_redistributions_applied', 'extra_redistributions_declined_after_use']
    for n, s in stats.items():
        rows.append({'application': summary['application'], 'players': n,
                     **{k: s[k] for k in keys},
                     'migration_duplication_per_opportunity_pct': 100 * s['duplicate_uses'] / s['power_decisions_offered'] if s['power_decisions_offered'] else 0})

result = {'method': 'Count the Elephants decision and all Migration resolutions between each selected Migration and the next Event selection. Verify the expected actor counts for the recorded rule version. Applied means a non-skipped additional two-system redistribution; this does not claim an independent causal effect on wins.',
          'rows': rows, 'games': details}
(root / 'elephant-migration-audit.json').write_text(json.dumps(result, indent=2) + '\n')
with (root / 'elephant-migration-audit.csv').open('w', newline='') as f:
    w = csv.DictWriter(f, fieldnames=list(rows[0]))
    w.writeheader()
    w.writerows(rows)
lines = ['# Elephants and Migration: actual power use', '', result['method'], '',
         'The original pre-expansion.12 policy did not opt into Migration. Expansion.12 and .13 use the existing public Migration planner to opt in when it finds a beneficial redistribution, subject to its unchanged Reserve/slot checks. The unchanged expansion.13 policy does not choose restored Migration immunity. Even when selected, a copy can be declined later if preceding redistributions remove its benefit.', '',
         '| Build | Players | Elephants appearances | Migration selected | Power decision offered | Duplicate uses | As selector | As non-selector | Extra redistributions applied |',
         '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |']
for r in rows:
    lines.append('| ' + ' | '.join(str(r[k]) for k in ['application', 'players', 'elephant_appearances', 'migration_selected_games', 'power_decisions_offered', 'duplicate_uses', 'duplicate_as_selector', 'duplicate_as_nonselector', 'extra_redistributions_applied']) + ' |')
lines += ['', 'A power decision is absent if both slots were already spent or the player had no Reserve rocket. All games, decisions and selected systems are retained in elephant-migration-audit.json. These are computer-policy observations, not a claim about optimal human play.', '']
(root / 'elephant-migration-audit.md').write_text('\n'.join(lines))
print(json.dumps({'rows': rows}, indent=2))
