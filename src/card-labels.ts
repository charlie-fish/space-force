import { CARD_MAP } from "./content.js";
import type { Game } from "./types.js";

/** The stable card ID keeps existing ownership/commands; old records replay their original text. */
export function cardTitle(game: Pick<Game, "config">, id: string) {
  return id === "tech.insurance" && game.config.techNames !== "compensation"
    ? "Insurance"
    : CARD_MAP[id].title;
}
