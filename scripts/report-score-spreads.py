#!/usr/bin/env python3
"""Describe the retained 600-game study without rerunning or rescoring games."""
import csv, gzip, hashlib, html, json, statistics
from decimal import Decimal, ROUND_HALF_UP
from collections import Counter
from pathlib import Path

source=Path('work/computer-mix-4.1.0')
out=Path('docs/reports/base-score-spreads-4.1.0')
summary=json.loads((source/'summary.json').read_text())
assert summary['completed']==len(summary['cases'])==600
rows=[];histograms=[];artifacts=[]
for count in range(2,8):
    values={k:[] for k in ['all_players','winning_players','winning_score_per_game','first_second_gap','highest_lowest_gap']}
    cases=[c for c in summary['cases'] if c['players']==count]
    assert len(cases)==100
    for case in cases:
        path=source/(case['id']+'.json.gz');raw=path.read_bytes();record=json.loads(gzip.decompress(raw))
        assert record['identity']==summary['identity'] and record['scenario']==case
        game=record['game'];assert game['phase']=='finished'
        pts={s['player']:s['total'] for s in game['scores']};ordered=sorted(pts.values(),reverse=True)
        assert all(pts[p]==ordered[0] for p in game['winners'])
        values['all_players']+=list(pts.values())
        values['winning_players'] += [pts[p] for p in game['winners']]
        values['winning_score_per_game'].append(ordered[0])
        values['first_second_gap'].append(ordered[0]-ordered[1])
        values['highest_lowest_gap'].append(ordered[0]-ordered[-1])
        artifacts.append({'id':case['id'],'sha256':hashlib.sha256(raw).hexdigest()})
    for scope,x in values.items():
        rows.append({'players':count,'scope':scope,'n':len(x),'minimum':min(x),'maximum':max(x),'range':max(x)-min(x),'mean':statistics.mean(x),'median':statistics.median(x),'populationStandardDeviation':statistics.pstdev(x)})
        for score,n in sorted(Counter(x).items()):histograms.append({'players':count,'scope':scope,'points':score,'observations':n,'percent':100*n/len(x)})
out.mkdir(parents=True,exist_ok=True)
def csvfile(name,data):
    with (out/name).open('w',newline='') as f:
        w=csv.DictWriter(f,fieldnames=data[0].keys());w.writeheader();w.writerows(data)
method='Historical Base study: 600 completed games, 100 at each player count, Normal turns, Normal homes, Random Techs and Random Events. These are the original HAL/Skynet/Ultron games from v4.1.0, before the new Base Ultron policy. No games were rerun or rescored. Winning-player statistics include every declared winner (including shared victories); a separate winning-score-per-game series counts each game once. A zero first-to-second point gap means tied points before the Credit tie-break.'
report={'method':method,'studyIdentity':summary['identity'],'sourceManifestSHA256':hashlib.sha256((source/'manifest.json').read_bytes()).hexdigest(),'sourceRecords':artifacts,'rows':rows,'histograms':histograms}
(out/'summary.json').write_text(json.dumps(report,indent=2)+'\n')
csvfile('score-spreads.csv',rows);csvfile('score-histograms.csv',histograms)
rounded=lambda x:str(Decimal(str(x)).quantize(Decimal('0.01'),rounding=ROUND_HALF_UP))
table=['| Players | All scores: range · mean · median | Winning-player scores: range · mean · median | First-to-second gap: range · mean |','| --- | --- | --- | --- |']
for count in range(2,8):
    get=lambda scope:next(r for r in rows if r['players']==count and r['scope']==scope)
    a,w,g=map(get,['all_players','winning_players','first_second_gap'])
    table.append(f"| {count} | {a['minimum']}–{a['maximum']} · {rounded(a['mean'])} · {a['median']:g} | {w['minimum']}–{w['maximum']} · {rounded(w['mean'])} · {w['median']:g} | {g['minimum']}–{g['maximum']} · {rounded(g['mean'])} |")
md='# Score spreads in the original 600 Base games\n\n'+method+'\n\n'+'\n'.join(table)+'\n\nCSV/JSON files also include standard deviations, the highest-to-lowest gap in each game, full score frequencies and hashes for all 600 source records.\n'
(out/'README.md').write_text(md)
body='<table><thead><tr>'+''.join(f'<th>{html.escape(s.strip())}</th>' for s in table[0].strip('|').split('|'))+'</tr></thead><tbody>'
for line in table[2:]:body+='<tr>'+''.join(f'<td>{html.escape(s.strip())}</td>' for s in line.strip('|').split('|'))+'</tr>'
body+='</tbody></table>'
(out/'report.html').write_text('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Space Force score spreads</title><style>body{font:16px/1.5 system-ui,sans-serif;max-width:1100px;margin:2rem auto;padding:0 1rem;color:#242034}.scroll{overflow:auto}table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:.65rem;border-bottom:1px solid #ccc}a{color:#154e83}</style><h1>Score spreads in the original 600 Base games</h1><p>'+html.escape(method)+'</p><div class="scroll">'+body+'</div><p><a href="score-spreads.csv">Statistics CSV</a> · <a href="score-histograms.csv">Full frequencies CSV</a> · <a href="summary.json">Source provenance and full results</a></p></html>')
files=sorted(p for p in out.iterdir() if p.is_file() and p.name!='SHA256SUMS.txt')
(out/'SHA256SUMS.txt').write_text(''.join(f'{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.name}\n' for p in files))
print(md)
