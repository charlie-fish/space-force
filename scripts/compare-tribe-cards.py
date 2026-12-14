"""Compare matched predeclared self-play cohorts; resample whole paired games."""
import os
os.environ.setdefault('OPENBLAS_NUM_THREADS', '1')
os.environ.setdefault('MPLCONFIGDIR', '/tmp/space-force-matplotlib')
from pathlib import Path
import csv
import gzip
import hashlib
import html
import json
import sys
import numpy as np

previous = Path('catalog/expansion/ultron-2')
current = Path(sys.argv[1] if len(sys.argv) > 1 else 'catalog/expansion/cards-2')
output = current
output.mkdir(parents=True, exist_ok=True)

def load(root):
    records = {}
    with gzip.open(root / 'games.jsonl.gz', 'rt') as f:
        for line in f:
            r = json.loads(line)
            assert r['final']['phase'] == 'finished'
            assert r['c']['id'] not in records
            records[r['c']['id']] = r
    return records

old, new = load(previous), load(current)
assert len(old) == len(new) == 1440 and old.keys() == new.keys()
for key in old:
    for field in ['id', 'count', 'seed', 'actionMode', 'homeSystems', 'deal']:
        assert old[key]['c'][field] == new[key]['c'][field], (key, field)
    for field in ['engine', 'content']:
        assert old[key]['final'][field] != new[key]['final'][field]

summary = json.loads((current / 'summary.json').read_text())
objectives = list(dict.fromkeys(r['objective'] for r in summary['tribes']))
animals = list(dict.fromkeys(r['animal'] for r in summary['tribes']))
ids = [n.lower() for n in objectives + animals]
rng = np.random.default_rng(1431446)
reps = 2000
balance, changes, lions = [], [], []
bootstrap_deltas = {'Objectives': [], 'Animals': []}

# Make the balance measure comparable across player counts: a 5-point gap at
# seven players is larger relative to equal chance than at two players.
def dispersion(win_share, count):
    return np.abs(win_share * count - 1).mean(axis=-1) * 100

for count in range(2, 8):
    keys = [k for k in old if old[k]['c']['count'] == count]
    size = len(keys)
    exposure = np.zeros((size, 24))
    w0 = np.zeros_like(exposure)
    w1 = np.zeros_like(exposure)
    completion0 = np.zeros_like(exposure)
    completion1 = np.zeros_like(exposure)
    for i, key in enumerate(keys):
        for group, win, completion in [(old, w0, completion0), (new, w1, completion1)]:
            r = group[key]
            for p in r['result']['players']:
                columns = [ids[:12].index(p['objective']), 12 + ids[12:].index(p['animal'])]
                for j in columns:
                    win[i, j] = p['winShare']
                    completion[i, j] = float(p['objectiveMet'])
                    if group is old:
                        exposure[i, j] = 1
    denominators = exposure.sum(axis=0)
    assert len(set(denominators)) == 1
    rate0, rate1 = w0.sum(axis=0) / denominators, w1.sum(axis=0) / denominators
    # Stratify by turn mode; paired old/new games and every player's result
    # stay together. Cards were controlled, so these intervals are descriptive.
    weights = np.zeros((reps, size))
    for mode in ['normal', 'simultaneous']:
        chosen = [i for i, k in enumerate(keys) if old[k]['c']['actionMode'] == mode]
        weights[:, chosen] = rng.multinomial(len(chosen), [1 / len(chosen)] * len(chosen), size=reps)
    bootstrap_n = weights @ exposure
    br0, br1 = (weights @ w0) / bootstrap_n, (weights @ w1) / bootstrap_n
    for dimension, indexes in [('Objectives', slice(0, 12)), ('Animals', slice(12, 24))]:
        a, b = dispersion(rate0[indexes], count), dispersion(rate1[indexes], count)
        delta = dispersion(br1[:, indexes], count) - dispersion(br0[:, indexes], count)
        low, high = np.quantile(delta, [.025, .975])
        bootstrap_deltas[dimension].append(delta)
        balance.append({'players': count, 'dimension': dimension, 'old_relative_deviation_pct': a,
                        'new_relative_deviation_pct': b, 'change': b-a,
                        'change_bootstrap95_low': low, 'change_bootstrap95_high': high,
                        'relative_reduction_pct': 100*(a-b)/a,
                        'old_min_win_share_pct': float(rate0[indexes].min()*100),
                        'old_max_win_share_pct': float(rate0[indexes].max()*100),
                        'new_min_win_share_pct': float(rate1[indexes].min()*100),
                        'new_max_win_share_pct': float(rate1[indexes].max()*100)})
    for j, name in enumerate(objectives + animals):
        low, high = np.quantile((br1[:, j]-br0[:, j])*100, [.025,.975])
        changes.append({'players':count, 'dimension':'Objective' if j<12 else 'Animal', 'name':name,
                        'appearances':int(denominators[j]), 'old_win_share_pct':rate0[j]*100,
                        'new_win_share_pct':rate1[j]*100, 'change_pp':(rate1[j]-rate0[j])*100,
                        'change_bootstrap95_low_pp':low, 'change_bootstrap95_high_pp':high,
                        'old_objective_completion_pct':completion0[:,j].sum()/denominators[j]*100,
                        'new_objective_completion_pct':completion1[:,j].sum()/denominators[j]*100})
    for version, group in [('previous',old),('revised',new)]:
        selected={}
        total=0
        for key in keys:
            p=next((p for p in group[key]['final']['players'] if p['tribe']['animal']=='lions'),None)
            if p:
                tech=p['tribe']['lionTech']; selected[tech]=selected.get(tech,0)+1; total+=1
        for tech,n in selected.items():
            lions.append({'players':count,'version':version,'tech':tech,'selections':n,'lion_appearances':total,'selection_pct':100*n/total})
        if version=='revised':
            assert selected.get('tech.government-incentives',0)<=total//3
            assert selected.get('tech.frontier-pioneer',0)<=total//3

pooled=[]
for dimension in ['Objectives','Animals']:
    rows=[r for r in balance if r['dimension']==dimension]
    delta=np.mean(bootstrap_deltas[dimension],axis=0)
    lo,hi=np.quantile(delta,[.025,.975])
    before=float(np.mean([r['old_relative_deviation_pct'] for r in rows]))
    after=float(np.mean([r['new_relative_deviation_pct'] for r in rows]))
    pooled.append({'dimension':dimension,'old_relative_deviation_pct':before,'new_relative_deviation_pct':after,
                   'relative_reduction_pct':100*(before-after)/before,'change':after-before,
                   'change_bootstrap95_low':float(lo),'change_bootstrap95_high':float(hi)})

result={'games_per_cohort':1440,'matched_game_pairs':1440,'player_results_per_cohort':5472,
        'application':summary['application'],'strategy':summary['strategy'],
        'date':'2026-12-14','bootstrap_replicates':reps,'bootstrap_seed':1431446,
        'balance_measure':'Mean absolute difference of pooled win share from 1/player-count, divided by 1/player-count. Lower is closer to equal; each of 12 cards weighted equally, then six player counts equally.',
        'pooled':pooled,'by_count':balance,'cards':changes,'lions':lions,
        'limitations':[
            'Combined designer card changes and Lions starting-Tech diversity; cannot isolate the causal effect of a particular card or of the selection cap.',
            'Controlled legal deals, seats, seeds and action modes match the prior study. Diverging decisions change subsequent seeded random draws and game histories; later Event selections need not match.',
            'Each Tribe/count cell has only 5–8 appearances. Pooled card results are more useful, but still preliminary.',
            'This measures one Ultron policy, not optimal human play. Unchanged HAL/Skynet were not opponents in this study.',
            'Approximate 95% bootstrap intervals resample entire paired games within player count and action mode. They preserve player dependence within a game but do not establish independent random sampling of these controlled matchups, and are not adjusted for multiple comparisons.',
            'Normal random homes, random Techs and full Events; half normal and half simultaneous turns. No mirrored-home or No Events claim.',
            'Whole-game win shares split tied victories equally; the game still uses its ordinary score and Credits tie-break.'
        ]}
def card(name,count):
    return next(r for r in changes if r['name']==name and r['players']==count)
def transition(name,count):
    r=card(name,count)
    return f"{r['old_win_share_pct']:.1f}% to {r['new_win_share_pct']:.1f}%"
result['interpretation']=[
    f"Animal Power balance is closer to equal on the observed pooled measure: deviation fell from {pooled[1]['old_relative_deviation_pct']:.1f}% to {pooled[1]['new_relative_deviation_pct']:.1f}% ({pooled[1]['relative_reduction_pct']:.1f}% reduction). Five of six player counts improved; two-player Animal dispersion was slightly worse.",
    f"Objective balance did not improve overall: deviation rose from {pooled[0]['old_relative_deviation_pct']:.1f}% to {pooled[0]['new_relative_deviation_pct']:.1f}%. Two-, three- and seven-player Objective dispersion improved; four-, five- and six-player dispersion worsened.",
    "Both overall paired-bootstrap intervals include zero. These directional findings are preliminary, not confirmed balance improvements or proof that an individual card caused the change.",
    f"Storks gained win share at every count: {transition('Storks',2)} at two players and {transition('Storks',4)} at four players. At six players their new 16.7% matches the equal-chance reference, while their new two-player share is above 50%.",
    f"Lions remain a strong outlier despite the starting-Tech cap. Four-player win share increased from {transition('Lions',4)}; new shares are 33.1%, 25.0% and 25.0% at five, six and seven players, against references of 20.0%, 16.7% and 14.3%. This warrants further tests, rather than assuming the Lions changes are sufficient.",
    f"Dolphins moved closer to equal in two-player games ({transition('Dolphins',2)}) and three-player games ({transition('Dolphins',3)}), but their new five-player share is only 14.7% against a 20% reference. The reduction is not uniformly beneficial at every count.",
    f"Rats lost much of their three- and five-player advantage ({transition('Rats',3)} and {transition('Rats',5)}), while remaining above equal chance at two and four players.",
    f"Sprawling's three-player result moved from {transition('Sprawling',3)}, with Objective completion rising from 58.3% to 84.7%. Cautious reached 27.1% at six players, while Wealthy fell to 9.7%; their equal-chance reference is 16.7%. These are useful next playtest priorities.",
    "Chameleons remain weak in two-player Ultron games (27.8% win share), and Elephants remain weak at six players (6.9%). Their cards were unchanged, so these results also demonstrate matchup and policy effects."
]
(output/'comparison.json').write_text(json.dumps(result,indent=2)+'\n')
for filename,rows in [('balance-comparison.csv',balance),('card-comparison.csv',changes),('lions-starting-techs.csv',lions)]:
    with (output/filename).open('w',newline='') as f:
        writer=csv.DictWriter(f,fieldnames=list(rows[0]));writer.writeheader();writer.writerows(rows)

def table(headers,rows):
    return '| '+' | '.join(headers)+' |\n| '+' | '.join('---' for _ in headers)+' |\n'+''.join('| '+' | '.join(str(x) for x in row)+' |\n' for row in rows)
lines=['# Revised expansion cards: matched Tribe balance study','',
       '14 December 2026 · expansion.6 · 1,440 new completed Ultron v Ultron games against the archived 1,440-game baseline. All 144 Tribes appear at every player count, in the same seats, deals, seeds and turn modes.','',
       '## Overall balance measure','',
       'Win shares split tied victories equally. Each card is compared with the equal-chance reference (50%, 33.3%, 25%, 20%, 16.7%, 14.3% by player count). The measure below is the average absolute deviation divided by that reference; lower means closer to equal. Each of the twelve cards and each player count has equal weight.','',
       table(['Dimension','Previous deviation','Revised deviation','Relative reduction','95% interval for change'],[[r['dimension'],f"{r['old_relative_deviation_pct']:.1f}%",f"{r['new_relative_deviation_pct']:.1f}%",f"{r['relative_reduction_pct']:.1f}%",f"{r['change_bootstrap95_low']:.1f} to {r['change_bootstrap95_high']:.1f}"]for r in pooled]),
       'A negative change means improved balance on this measure. An interval spanning zero leaves the direction uncertain. These are descriptive, paired bootstrap intervals, not a formal multiple-comparison-adjusted verdict.','',
       '## Balance by player count','',
       table(['Players','Dimension','Previous deviation','Revised deviation','Reduction','95% interval for change'],[[r['players'],r['dimension'],f"{r['old_relative_deviation_pct']:.1f}%",f"{r['new_relative_deviation_pct']:.1f}%",f"{r['relative_reduction_pct']:.1f}%",f"{r['change_bootstrap95_low']:.1f} to {r['change_bootstrap95_high']:.1f}"]for r in balance])]
at=lines.index('## Balance by player count')
lines[at:at]=['## Interpretation','']+['- '+x for x in result['interpretation']]+['']
for dimension in ['Objective','Animal']:
    lines+=['',f'## {dimension} win shares: previous → revised','',table([dimension]+[f'{n} players'for n in range(2,8)],[[name]+[f"{r['old_win_share_pct']:.1f}% → {r['new_win_share_pct']:.1f}%"for n in range(2,8)for r in changes if r['dimension']==dimension and r['name']==name and r['players']==n]for name in (objectives if dimension=='Objective'else animals)])]
lines+=['','## Objective completion: previous → revised','',table(['Objective']+[f'{n} players'for n in range(2,8)],[[name]+[f"{r['old_objective_completion_pct']:.1f}% → {r['new_objective_completion_pct']:.1f}%"for n in range(2,8)for r in changes if r['dimension']=='Objective'and r['name']==name and r['players']==n]for name in objectives]),'','## Lions starting Tech selections','',table(['Players','Cohort','Tech','Selections','Share'],[[r['players'],r['version'],r['tech'].removeprefix('tech.'),r['selections'],f"{r['selection_pct']:.1f}%"]for r in lions]),'','## Limits and reproduction','']+['- '+x for x in result['limitations']]+['','All scheduled cases must finish and pass exact command replay. The original cohort and its report remain unchanged. The new compressed manifest records the full schedule, revised Lions rotations and compiled source hashes. `games.jsonl.gz` retains every new final state and command journal.','',
'Open `report.html` for the new 144-Tribe matrix; open `comparison.html` for this before/after analysis. `all-144-tribes.csv` contains all six player-count columns. The card/Tribe CSVs include denominators and uncertainty. Reproduce the comparison with `python scripts/compare-tribe-cards.py catalog/expansion/cards-2`.','']
markdown='\n'.join(lines)
(output/'comparison.md').write_text(markdown)
# Static HTML counterpart, including every table; no JavaScript or web access.
body=[];in_table=False
for line in lines:
    for part in line.split('\n'):
        if part.startswith('|'):
            cells=[c.strip()for c in part.strip('|').split('|')]
            if all(c=='---'for c in cells):continue
            if not in_table:body.append('<div class="wrap"><table>');in_table=True
            body.append('<tr>'+''.join('<td>'+html.escape(c)+'</td>'for c in cells)+'</tr>')
        else:
            if in_table:body.append('</table></div>');in_table=False
            if part.startswith('# '):body.append('<h1>'+html.escape(part[2:])+'</h1>')
            elif part.startswith('## '):body.append('<h2>'+html.escape(part[3:])+'</h2>')
            elif part:body.append('<p>'+html.escape(part)+'</p>')
if in_table:body.append('</table></div>')
(output/'comparison.html').write_text('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; connect-src \'none\'"><title>Space Force revised Tribe cards comparison</title><style>body{font:16px system-ui;color:#172331;background:#f7f8fa;max-width:1450px;margin:24px auto;padding:0 20px}p{line-height:1.55;max-width:1100px}.wrap{overflow:auto;margin:16px 0;background:white}table{border-collapse:collapse;font-size:14px;width:100%}td{padding:9px;border:1px solid #cbd3dd;white-space:nowrap}tr:first-child{font-weight:bold;background:#e7edf3}a{color:#064f9b}</style><p><a href="report.html">All 144 Tribe win rates</a></p>'+''.join(body)+'</html>')
print(json.dumps({'pooled':pooled,'balance_by_count':balance,'lions':lions},indent=2))
