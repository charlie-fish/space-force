"""Render the complete self-play matrix as six printable pages; no game assets."""
import hashlib
import json
import os
from pathlib import Path
import sys
import tempfile

os.environ.setdefault("MPLCONFIGDIR", str(Path(tempfile.gettempdir()) / "space-force-matplotlib"))
os.environ.setdefault("XDG_CACHE_HOME", str(Path(tempfile.gettempdir()) / "space-force-report-cache"))
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.backends.backend_pdf import PdfPages
from matplotlib.colors import TwoSlopeNorm
import numpy as np

root = Path(sys.argv[1] if len(sys.argv) > 1 else "catalog/expansion/ultron-2")
summary = json.loads((root / "summary.json").read_text())
objectives = list(dict.fromkeys(row["objective"] for row in summary["tribes"]))
animals = list(dict.fromkeys(row["animal"] for row in summary["tribes"]))
plt.rcParams.update({"font.size": 11, "pdf.fonttype": 42})
target = root / "balance-heatmaps.pdf"
with PdfPages(target, metadata={"Title": "Space Force: all 144 Tribes by player count", "Author": "Space Force offline playtest"}) as pdf:
    for n in range(2, 8):
        rows = [r for r in summary["tribes"] if r["players"] == n]
        coverage = next(c for c in summary["coverage"] if c["players"] == n)
        lookup = {(r["objective"], r["animal"]): r for r in rows}
        rates = np.array([[lookup[(o, a)]["win_rate_pct"] for a in animals] for o in objectives])
        mean = float(rates.mean())
        difference = rates - mean
        norm = TwoSlopeNorm(vmin=-50, vcenter=0, vmax=50)
        cmap = plt.get_cmap("PuOr")
        fig, ax = plt.subplots(figsize=(13, 12))
        fig.subplots_adjust(left=.15, right=.87, top=.87, bottom=.19)
        img = ax.imshow(difference, cmap=cmap, norm=norm, aspect="equal")
        ax.set_xticks(range(12), animals, rotation=42, ha="right", rotation_mode="anchor")
        ax.set_yticks(range(12), objectives)
        ax.set_xticks(np.arange(-.5, 12, 1), minor=True)
        ax.set_yticks(np.arange(-.5, 12, 1), minor=True)
        ax.grid(which="minor", color="white", linewidth=1)
        ax.tick_params(which="minor", bottom=False, left=False)
        for i in range(12):
            for j in range(12):
                rgba = cmap(norm(float(difference[i, j])))
                luminance = .2126 * rgba[0] + .7152 * rgba[1] + .0722 * rgba[2]
                ax.text(j, i, f"{rates[i,j]:.1f}%", ha="center", va="center", fontsize=11,
                        color="white" if luminance < .48 else "#14202b")
        bar = fig.colorbar(img, ax=ax, fraction=.035, pad=.035, extend="both")
        bar.set_label("Difference from cohort mean (percentage points)", fontsize=10)
        bar.ax.tick_params(labelsize=10)
        fig.suptitle(f"Ultron v Ultron — {n} players", fontsize=19, y=.975)
        fig.text(.5, .937, f"{coverage['games']} games · {coverage['appearances_per_tribe']} appearances per Tribe · normal and simultaneous turns",
                 ha="center", fontsize=12)
        fig.text(.5, .908, f"Cells show win rate including shared victories. Cohort mean: {mean:.1f}%.", ha="center", fontsize=11)
        fig.text(.08, .085, "PRELIMINARY: only 5–8 observations per combination/count. Zero observed wins does not mean a Tribe cannot win.", fontsize=10)
        fig.text(.08, .061, "Use the pooled Objective/Animal results for initial signals. CSVs include sample sizes, uncertainty and win shares with ties split.", fontsize=10)
        fig.text(.08, .037, f"{summary['strategy']} · offline expansion {summary['application']} · random normal homes, Techs and Events · 14 December 2026", fontsize=10)
        pdf.savefig(fig)
        plt.close(fig)

checksums = root / "SHA256SUMS.txt"
html = root / "report.html"
contents = html.read_text()
if 'href="balance-heatmaps.pdf"' not in contents:
    html.write_text(contents.replace('<div class="links">', '<div class="links"><a href="balance-heatmaps.pdf" download>Printable six-page PDF</a>', 1))
names = [line.split("  ", 1)[1] for line in checksums.read_text().splitlines() if line and not line.endswith("  balance-heatmaps.pdf")]
names.append("balance-heatmaps.pdf")
checksums.write_text("\n".join(f"{hashlib.sha256((root / name).read_bytes()).hexdigest()}  {name}" for name in names) + "\n")
print(json.dumps({"pdf": str(target), "pages": 6}))
