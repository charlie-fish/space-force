"""Package a verified matched card study and its clean offline playtest."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import gzip
import hashlib
import json
import shutil
import sys

root=Path(sys.argv[1] if len(sys.argv)>1 else 'catalog/expansion/cards-8')
revision=int(root.name.split('-')[-1])
run=int(sys.argv[2]) if len(sys.argv)>2 else None
assert run, 'Pass the GitHub study run ID as the second argument'
summary=json.loads((root/'summary.json').read_text())
assert summary['games']==1440 and len(summary['tribes'])==864
assert (root/'comparison.json').exists()
manifest=root/'manifest.json.gz'
spec=json.loads(gzip.decompress(manifest.read_bytes()))
baseline=Path('catalog/expansion')/spec.get('previous_study','ultron-2')
with gzip.open(root/'games.jsonl.gz','rt') as f:
    sample=json.loads(next(f))
game=next(Path(f'work/cards-{revision}-package').glob('*-local.zip'))
with ZipFile(game) as z:
    assert z.testzip() is None
    build=json.loads(z.read('EXPANSION-BUILD.json'))
    assert not build['dirty'] and build['version']==summary['application']
    assert build['baseline']['expansion']['engine']==sample['final']['engine']
    assert build['baseline']['expansion']['content']==sample['final']['content']
    assert "connect-src 'none'; form-action 'none'" in z.read('index.html').decode()
metadata={
    'application':summary['application'],'strategy':summary['strategy'],
    'engine':sample['final']['engine'],'content':sample['final']['content'],
    'source_commit':build['commit'],'github_study_run':run,
    'github_study_url':f'https://github.com/charlie-fish/space-force/actions/runs/{run}',
    'games':1440,'player_results':5472,'tribe_player_count_cells':864,
    'manifest_sha256':hashlib.sha256(manifest.read_bytes()).hexdigest(),
    'previous_source_commit':spec['previous_source_commit'],
    'previous_study':baseline.name,'offline':True,'date':'2026-12-14',
}
(root/'STUDY-BUILD.json').write_text(json.dumps(metadata,indent=2)+'\n')
policy=Path(f'work/{root.name}-policy-control.json')
if policy.exists():
    control=json.loads(policy.read_text());assert control['new_source']==build['commit']
    shutil.copyfile(policy,root/'POLICY-CONTROL.json')
setup=Path(f'work/{root.name}-setup-audit.json')
if setup.exists():shutil.copyfile(setup,root/'SETUP-CONTROL.json')
(root/'baseline').mkdir(exist_ok=True)
for name in ['summary.json','manifest.json.gz','games.jsonl.gz','README.md']:
    shutil.copyfile(baseline/name,root/'baseline'/name)
if revision >= 8:
    for name in ['comparison.json','comparison.md','card-comparison.csv','elephant-migration-audit.json','elephant-migration-audit.md']:
        shutil.copyfile(baseline/name,root/'baseline'/name)
    shutil.copyfile(baseline/'comparison.html',root/'earlier-card-changes.html')
    shutil.copyfile(baseline/'card-comparison.csv',root/'earlier-card-comparison.csv')
if revision >= 5:
    for study in ['ultron-2']+[f'cards-{i}' for i in range(2,revision-1)]:
        destination=root/'historical'/study
        destination.mkdir(parents=True,exist_ok=True)
        for name in ['summary.json','manifest.json.gz','games.jsonl.gz','README.md']:
            shutil.copyfile(Path('catalog/expansion')/study/name,destination/name)
(root/'analysis-scripts').mkdir(exist_ok=True)
analysis_scripts=['compare-tribe-cards.py','plot-tribe-report.py','create-card-study.mjs']
if revision >= 5: analysis_scripts.append('card-balance-history.py')
if revision >= 7: analysis_scripts.append('elephant-migration-audit.py')
for name in analysis_scripts:
    shutil.copyfile(Path('scripts')/name,root/'analysis-scripts'/name)

readme=(root/'README.md').read_text()
readme=readme.split('The separate strength comparison rotates')[0].split('\n## Card revision comparison')[0].rstrip()
readme+=f'''\n\n## Card revision comparison\n\nOpen comparison.html for the matched before/after analysis, or comparison.md for plain text. card-comparison.csv and balance-comparison.csv record every pooled card/player-count result and the dispersion measure; lions-starting-techs.csv audits the Tech selection caps. report.html and balance-heatmaps.pdf show the new 144-Tribe results. all-144-tribes.csv is the spreadsheet version.\n\n{spec['description']}\n\nEach Tribe/count cell still has only 5–8 appearances; use the pooled results as preliminary evidence. Mean relative absolute deviation from equal win share is lower when pooled card balance is closer to equal. Approximate paired bootstrap intervals resample whole games within player count and action mode and are not adjusted for multiple comparisons.\n\nThe baseline/ folder preserves {baseline.name}'s 1,440-game corpus, manifest and summary. The top-level corpus contains the 1,440 new games, not a mixture of cohorts. No scheduled game is discarded. Full new command replay was required by the study runner. No human game records, live services or production data were used.\n\nThe source is frozen at commit {build['commit']} on expansion/offline. Compiled source hashes are in manifest.json.gz and every game record. Reproduce the study from that commit, then run the retained reporting scripts from the reporting commit. SHA256SUMS.txt covers all included data and reports. No expansion merge or live deployment has occurred.\n'''
if revision >= 8:
    readme += '\n## Restored opt-out: regression comparison\n\nExpansion.13 restores Migration opt-out alongside duplication. The unchanged Ultron policy does not choose immunity. Its 1,440 games repeat expansion.12 outcomes; this is regression verification, not independent balance evidence for opt-out. Open earlier-card-changes.html for the preceding Wealthy/Migration balance comparison against expansion.11, or earlier-card-comparison.csv for its spreadsheet. baseline/comparison.md also retains the plain-text comparison. Focused engine/UI/replay tests exercise the restored human choice.\n'
if revision >= 7:
    readme += '\n## Elephants and Migration\n\nOpen elephant-migration-audit.md for actual opt-in counts, copies as selecting/non-selecting player, and additional completed redistributions by player count. The audit checks the recorded choices and resolution count for every selected Migration. wealthy-history.csv contains historical Wealthy thresholds and success rates.\n'
(root/'README.md').write_text(readme)
if revision >= 5:
    with (root/'README.md').open('a') as f:
        f.write(f'''\n## All versions and card rankings\n\nOpen history-comparison.html for all {revision} completed balance cohorts, the three tested Fertile requirements, the fleet Objective changes, and both twelve-card rankings. card-rankings.csv includes signed performance relative to equal chance and all six player-count win rates, fractional win shares and sample sizes. fertile-history.csv, fleet-objectives-history.csv and wealthy-history.csv include actual win rates, fractional shares, success counts and completion rates under each historical rule. balance-history.csv compares Objectives, Animals, their predeclared equal-weight combined measure and all 144 Tribe combinations. Lower deviation is closer to equal.\n\nThe historical/ folder includes the older {revision-2} raw cohorts; baseline/ is the preceding completed study. Together with the current top-level corpus these preserve all {1440*revision:,} completed games used in the {revision}-version comparison. Expansion.9 had no full balance study. Reproduce the history analysis directly inside the extracted report with `python analysis-scripts/card-balance-history.py . reproduced`. The script reads the retained baseline and historical folders automatically. No newer rule is applied to older game outcomes.\n''')
page=(root/'report.html').read_text()
if 'href="comparison.html"' not in page:
    page=page.replace('<div class="links">','<div class="links"><a href="comparison.html">Before/after card balance</a><a href="comparison.md" download>Comparison — plain text</a>',1)
if revision >= 5 and 'href="history-comparison.html"' not in page:
    page=page.replace('<div class="links">','<div class="links"><a href="history-comparison.html">All versions and card rankings</a><a href="card-rankings.csv" download>Rankings CSV</a><a href="fertile-history.csv" download>Fertile history CSV</a>',1)
if revision >= 7 and 'href="elephant-migration-audit.md"' not in page:
    page=page.replace('<div class="links">','<div class="links"><a href="elephant-migration-audit.md" download>Elephants Migration use audit</a><a href="wealthy-history.csv" download>Wealthy history CSV</a>',1)
if revision >= 8 and 'href="earlier-card-changes.html"' not in page:
    page=page.replace('<div class="links">','<div class="links"><a href="earlier-card-changes.html">Wealthy/Migration balance changes</a><a href="earlier-card-comparison.csv" download>Earlier card changes CSV</a>',1)
    comparison=(root/'comparison.html').read_text()
    comparison=comparison.replace('<p><a href="report.html">','<p><a href="earlier-card-changes.html">Wealthy/Migration changes against expansion.11</a> · <a href="report.html">',1)
    (root/'comparison.html').write_text(comparison)
(root/'report.html').write_text(page)
rows=[f'# All 144 Tribes — card revision {revision}','',
      'Win rate includes sole and shared victories. Appearances per cell remain 5–8; the report contains uncertainty and fractional win shares.','',
      '| Tribe | 2 players | 3 players | 4 players | 5 players | 6 players | 7 players |',
      '| --- | ---: | ---: | ---: | ---: | ---: | ---: |']
names=list(dict.fromkeys(r['tribe'] for r in summary['tribes']))
for name in names:
    cells=[]
    for n in range(2,8):
        r=next(r for r in summary['tribes'] if r['tribe']==name and r['players']==n)
        cells.append(f"{r['win_rate_pct']:.1f}% (n={r['appearances']})")
    rows.append('| '+name+' | '+' | '.join(cells)+' |')
(root/'all-144-tribes.md').write_text('\n'.join(rows)+'\n')
shutil.copyfile(root/'comparison.md',f'docs/TRIBE_CARD_BALANCE_{revision}.md')
checks=[p for p in sorted(root.rglob('*')) if p.is_file() and p.name!='SHA256SUMS.txt']
(root/'SHA256SUMS.txt').write_text(''.join(f"{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(root)}\n"for p in checks))

out=Path('offline-downloads');out.mkdir(exist_ok=True)
game_name=f"Space-Force-Expansion-{summary['application']}.zip"
shutil.copyfile(game,out/game_name)
report=out/f'Space-Force-Tribe-Cards-{revision}-Report.zip'
with ZipFile(report,'w',ZIP_DEFLATED,compresslevel=9) as z:
    for p in sorted(root.rglob('*')):
        if p.is_file():z.write(p,p.relative_to(root))
with ZipFile(report) as z:
    assert z.testzip() is None
    for line in z.read('SHA256SUMS.txt').decode().splitlines():
        h,name=line.split('  ',1);assert hashlib.sha256(z.read(name)).hexdigest()==h
(out/'SHA256SUMS.txt').write_text(''.join(f"{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.name}\n"for p in sorted(out.glob('*.zip'))))
older=[p.name for p in sorted(out.glob('*.zip')) if p.name not in [game_name,report.name]]
(out/'README.md').write_text(f'''# Offline expansion downloads\n\nThese public repository ZIPs do not expire or require GitHub Actions access.\n\nLatest revised cards:\n\n- {game_name}: clean offline build from source commit {build['commit']}. Extract all files, keep art next to index.html and open index.html in a desktop browser. Choose Expansion and Computer (Ultron). Start a new game to use the revised cards. Older saves retain their recorded rules.\n- {report.name}: 1,440 new matched self-play games, all 144 Tribe combinations at every player count, before/after comparison, historical comparisons, PDF, CSVs and full final boards/commands. Open comparison.html or report.html.\n\nPrevious revisions, retained for comparison:\n\n'''+''.join('- '+name+'\n' for name in older)+'''\nSHA256SUMS.txt verifies every ZIP. These files stay on expansion/offline; no live integration or deployment is included. They are outside public/ and are not fetched by the game.\n''')
print(json.dumps({'report_bytes':report.stat().st_size,'files':len(checks)+1,'game_bytes':game.stat().st_size,'source':build['commit']}))
