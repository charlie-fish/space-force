import { computerMove } from "../work/compiled/computer-expansion.js";

/** Simulate a human's legal choices through the same adapter as shipped bots. */
export function humanTestCommand(game, owner = 0) {
  const proxy = {
    ...game,
    config: {
      ...game.config,
      computerPlayers: [...new Set([...(game.config.computerPlayers ?? []), owner])],
    },
  };
  const move = computerMove(proxy, owner);
  if (!move) throw Error("No decision is available for the human test driver.");
  return move.command;
}
