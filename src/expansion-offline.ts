import { mountApp } from "./ui.js";

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;
export const EXPANSION_NAMESPACE = "space-force.expansion.v3:";

/** The base-game save, preferences and protected seats are outside this namespace. */
export function expansionStorage(
  storage?: StorageLike,
): StorageLike | undefined {
  if (!storage) return undefined;
  return {
    getItem: (key) => storage.getItem(EXPANSION_NAMESPACE + key),
    setItem: (key, value) => storage.setItem(EXPANSION_NAMESPACE + key, value),
    removeItem: (key) => storage.removeItem(EXPANSION_NAMESPACE + key),
  };
}

/** No lobby, OnlineClient, room session or community form is created. */
export function mountOfflineExpansion(
  root: HTMLElement,
  storage?: StorageLike,
) {
  root.ownerDocument.title = "Space Force · Offline expansion playtest";
  root.innerHTML =
    '<aside class="scope-note" role="note"><strong>Offline expansion playtest</strong> · Base game v3.0.0. Objectives & variable player powers · isolated offline saves.</aside><div class="expansion-game"></div>';
  return mountApp(
    root.querySelector<HTMLElement>(".expansion-game")!,
    expansionStorage(storage),
    {
      community: false,
      isolatedStorage: true,
      exportPrefix: "space-force-expansion",
      exportMetadata: { edition: "offline-expansion", baseline: "3.0.0" },
    },
  );
}
