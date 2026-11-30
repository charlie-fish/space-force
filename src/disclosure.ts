type StorageLike = Pick<Storage, "getItem" | "setItem">;

/** Keep native details controls stable across polling, view changes and reloads. */
export class DisclosureState {
  private values: Record<string, boolean> = {};
  private serialized = "";
  constructor(
    private readonly storage: StorageLike | undefined,
    private readonly scope: string,
  ) {
    try {
      this.values = JSON.parse(storage?.getItem(scope) ?? "{}");
    } catch {
      /* Session fallback. */
    }
    if (!this.values || typeof this.values !== "object") this.values = {};
  }
  private key(el: HTMLDetailsElement) {
    return (
      el.dataset.keep ||
      el.id ||
      el.className ||
      el.querySelector("summary")?.textContent ||
      ""
    );
  }
  set(key: string, open: boolean) {
    this.values[key] = open;
    this.save();
  }
  private save() {
    try {
      const serialized = JSON.stringify(this.values);
      if (serialized !== this.serialized) {
        this.storage?.setItem(this.scope, serialized);
        this.serialized = serialized;
      }
    } catch {
      /* Session fallback. */
    }
  }
  capture(root: HTMLElement) {
    root.querySelectorAll<HTMLDetailsElement>("details").forEach((el) => {
      const key = this.key(el);
      if (key) this.values[key] = el.open;
    });
    this.save();
  }
  restore(root: HTMLElement) {
    root.querySelectorAll<HTMLDetailsElement>("details").forEach((el) => {
      const key = this.key(el);
      if (typeof this.values[key] === "boolean") el.open = this.values[key];
    });
  }
  toggle = (event: Event) => {
    const el = event.target as HTMLDetailsElement;
    if (el.tagName === "DETAILS") {
      const key = this.key(el);
      if (key) this.set(key, el.open);
    }
  };
}
