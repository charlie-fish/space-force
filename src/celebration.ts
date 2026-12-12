/** A short, decorative winner burst. No assets, dependencies or animation loop. */
export class WinnerCelebration {
  private shown: string | null = null;
  private pending: { key: string; colours: string[] } | null = null;
  private burst: HTMLElement | null = null;
  private timer: number | undefined;
  constructor(private root: HTMLElement) {
    root.ownerDocument.addEventListener("visibilitychange", this.visibility);
  }
  show(key: string, colours: string[]) {
    this.pending = { key, colours };
    this.start();
  }
  private start() {
    const doc = this.root.ownerDocument,
      win = doc.defaultView,
      request = this.pending;
    if (
      !win ||
      !request ||
      !request.colours.length ||
      this.shown === request.key ||
      doc.visibilityState !== "visible"
    )
      return;
    const title = this.root.querySelector("#expedition-results h1");
    if (!title) return;
    this.shown = request.key;
    if (win.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    this.removeBurst();
    const rect = title.getBoundingClientRect();
    const x = Math.max(
      16,
      Math.min(win.innerWidth - 16, rect.left + rect.width / 2),
    );
    const y = Math.max(
      48,
      Math.min(win.innerHeight - 24, rect.top + rect.height / 2),
    );
    const burst = doc.createElement("div");
    burst.className = "winner-confetti";
    burst.setAttribute("aria-hidden", "true");
    for (let i = 0; i < 52; i++) {
      const piece = doc.createElement("i");
      const angle = Math.PI * (1.12 + Math.random() * 0.76),
        distance = 90 + Math.random() * Math.min(330, win.innerWidth / 2),
        dx = Math.cos(angle) * distance,
        dy = Math.sin(angle) * distance;
      piece.style.left = `${x}px`;
      piece.style.top = `${y}px`;
      piece.style.backgroundColor = request.colours[i % request.colours.length];
      piece.style.setProperty("--burst-x", `${dx}px`);
      piece.style.setProperty("--burst-y", `${dy}px`);
      piece.style.setProperty("--fall-x", `${dx * 1.5}px`);
      piece.style.setProperty("--fall-y", `${180 + Math.random() * 260}px`);
      piece.style.setProperty("--spin", `${240 + Math.random() * 720}deg`);
      piece.style.animationDuration = `${1500 + Math.random() * 700}ms`;
      piece.style.animationDelay = `${Math.random() * 140}ms`;
      burst.append(piece);
    }
    doc.body.append(burst);
    this.burst = burst;
    this.timer = win.setTimeout(() => this.removeBurst(), 2500);
  }
  private removeBurst() {
    this.root.ownerDocument.defaultView?.clearTimeout(this.timer);
    this.timer = undefined;
    this.burst?.remove();
    this.burst = null;
  }
  private visibility = () => {
    if (this.root.ownerDocument.visibilityState === "visible") this.start();
    else this.removeBurst();
  };
  reset() {
    this.pending = null;
    this.shown = null;
    this.removeBurst();
  }
  destroy() {
    this.reset();
    this.root.ownerDocument.removeEventListener(
      "visibilitychange",
      this.visibility,
    );
  }
}
