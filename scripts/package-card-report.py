"""Package the verified card-revision study and its clean offline playtest."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import gzip
import hashlib
import json
import shutil

root=Path('catalog/expansion/cards-2')
baseline=Path('catalog/expansion/ultron-2')
summary=json.loads((root/'summary.json').read_text())
assert summary['games']==1440 and len(summary['tribes'])==864
assert (root/'comparison.json').exists()
manifest=root/'manifest.json.gz'
metadata={
    'application':'3.0.0-expansion.6', 'strategy':'ultron-2-cards-2',
    'engine':'2.0.0-expansion.2','content':'tribes-objectives-powers-2',
    'source_commit':'174a615313832c6c3ed02c5659b681d6ccce2805',
    'github_study_run':49292422956,
    'github_study_url':'https://github.com/charlie-fish/space-force/actions/runs/49292422956',
    'games':1440,'player_results':5472,'tribe_player_count_cells':864,
    'manifest_sha256':hashlib.sha256(manifest.read_bytes()).hexdigest(),
    'previous_source_commit':'373dac966c6b72030063198571935fe2d50b47be',
    'offline':True, 'date':'2026-12-14',
}
(root/'STUDY-BUILD.json').write_text(json.dumps(metadata,indent=2)+'\n')
(root/'baseline').mkdir(exist_ok=True)
for name in ['summary.json','manifest.json.gz','games.jsonl.gz','README.md']:
    shutil.copyfile(baseline/name,root/'baseline'/name)
(root/'analysis-scripts').mkdir(exist_ok=True)
for name in ['compare-tribe-cards.py','plot-tribe-report.py','create-card-study.mjs']:
    shutil.copyfile(Path('scripts')/name,root/'analysis-scripts'/name)

readme=(root/'README.md').read_text()
# No mixed-version AI strength experiment was run for this card revision.
readme=readme.split('The separate strength comparison rotates')[0]
readme+='''\n## Card revision comparison\n\nOpen comparison.html for the matched before/after analysis, or comparison.md for plain text. card-comparison.csv and balance-comparison.csv record every pooled card/player-count result and the dispersion measure; lions-starting-techs.csv audits the Tech selection caps. report.html and balance-heatmaps.pdf show the new 144-Tribe results. all-144-tribes.csv is the spreadsheet version.\n\nThis experiment measures the combined effect of the designer's revised cards and the requested Lions selection cap. It cannot separate those causes. Each Tribe/count cell still has only 5–8 appearances; use the pooled results as preliminary evidence. Mean relative absolute deviation from equal win share is lower when pooled card balance is closer to equal. Approximate paired bootstrap intervals resample whole games within player count and action mode and are not adjusted for multiple comparisons.\n\nThe baseline/ folder preserves the original 1,440-game corpus, manifest and summary. The top-level corpus contains the 1,440 new games, not a mixture of cohorts. No scheduled game is discarded. Full new command replay was required by the study runner. No human game records, live services or production data were used.\n\nThe source is frozen at commit 174a615313832c6c3ed02c5659b681d6ccce2805 on expansion/offline. Compiled source hashes are in manifest.json.gz and every game record. Reproduce the study from that commit, then run the retained reporting scripts from the reporting commit. SHA256SUMS.txt covers all included data and reports. No expansion merge or live deployment has occurred.\n'''
(root/'README.md').write_text(readme)
page=(root/'report.html').read_text()
if 'href="comparison.html"' not in page:
    page=page.replace('<div class="links">','<div class="links"><a href="comparison.html">Before/after card balance</a><a href="comparison.md" download>Comparison — plain text</a>',1)
(root/'report.html').write_text(page)
rows=['# All 144 Tribes — revised expansion cards','',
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
shutil.copyfile(root/'comparison.md','docs/TRIBE_CARD_BALANCE_2.md')
checks=[p for p in sorted(root.rglob('*')) if p.is_file() and p.name!='SHA256SUMS.txt']
(root/'SHA256SUMS.txt').write_text(''.join(f"{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.relative_to(root)}\n"for p in checks))

out=Path('offline-downloads');out.mkdir(exist_ok=True)
game=next(Path('work/cards-2-package').glob('*-local.zip'))
with ZipFile(game) as z:
    assert z.testzip() is None
    build=json.loads(z.read('EXPANSION-BUILD.json'))
    assert build['commit']==metadata['source_commit'] and not build['dirty']
    assert build['version']==metadata['application']
    assert "connect-src 'none'; form-action 'none'" in z.read('index.html').decode()
shutil.copyfile(game,out/'Space-Force-Expansion-3.0.0-expansion.6.zip')
report=out/'Space-Force-Tribe-Cards-2-Report.zip'
with ZipFile(report,'w',ZIP_DEFLATED,compresslevel=9) as z:
    for p in sorted(root.rglob('*')):
        if p.is_file():z.write(p,p.relative_to(root))
with ZipFile(report) as z:
    assert z.testzip() is None
    for line in z.read('SHA256SUMS.txt').decode().splitlines():
        h,name=line.split('  ',1);assert hashlib.sha256(z.read(name)).hexdigest()==h
(out/'SHA256SUMS.txt').write_text(''.join(f"{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.name}\n"for p in sorted(out.glob('*.zip'))))
(out/'README.md').write_text('''# Offline expansion downloads\n\nThese public repository ZIPs do not expire or require GitHub Actions access.\n\nLatest revised cards:\n\n- Space-Force-Expansion-3.0.0-expansion.6.zip: clean offline build from source commit 174a615313832c6c3ed02c5659b681d6ccce2805. Extract all files, keep art next to index.html and open index.html in a desktop browser. Choose Expansion and Computer (Ultron). Start a new game to use the revised cards. Older saves retain their recorded rules.\n- Space-Force-Tribe-Cards-2-Report.zip: 1,440 new matched self-play games, all 144 Tribe combinations at every player count, before/after comparison, PDF, CSVs and both cohorts' final boards/commands. Open comparison.html or report.html.\n\nPrevious revision, retained for comparison:\n\n- Space-Force-Expansion-3.0.0-expansion.5.zip: the prior verified build from source commit 166cb411cf959dd21f722def989deb349615d645.\n- Space-Force-Ultron-2-Report.zip: the original 1,440-game study and Animal Power usage supplement.\n\nSHA256SUMS.txt verifies every ZIP. These files stay on expansion/offline; no live integration or deployment is included. They are outside public/ and are not fetched by the game.\n''')
print(json.dumps({'report_bytes':report.stat().st_size,'files':len(checks)+1,'game_bytes':game.stat().st_size}))
