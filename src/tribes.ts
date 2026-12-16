import { CARD_MAP } from "./content.js";
import type { AnimalId, Game, ObjectiveId, Player } from "./types.js";
import {
  EXPANSION_CONTENT,
  ELEVENTH_EXPANSION_CONTENT,
  TENTH_EXPANSION_CONTENT,
  FOURTH_EXPANSION_CONTENT,
  FIFTH_EXPANSION_CONTENT,
  SIXTH_EXPANSION_CONTENT,
  SEVENTH_EXPANSION_CONTENT,
  EIGHTH_EXPANSION_CONTENT,
  NINTH_EXPANSION_CONTENT,
  PREVIOUS_EXPANSION_CONTENT,
  THIRD_EXPANSION_CONTENT,
} from "./version.js";

export const OBJECTIVES: Record<ObjectiveId, { name: string; text: string }> = {
  amicable: {
    name: "Amicable",
    text: "At least 11 shared planets containing your Settlement and another player's Settlement.",
  },
  bright: {
    name: "Bright",
    text: "Printed Tech values total at least 24 with 2–3 players, or 20 with 4–7. Sabotage is 0; exclude Lions' starting Tech.",
  },
  cautious: {
    name: "Cautious",
    text: "At least 5 rockets remain in your Reserve.",
  },
  diverse: {
    name: "Diverse",
    text: "Settle at least two size-1 planets, two size-2 planets and one size-3 planet.",
  },
  economical: {
    name: "Economical",
    text: "At most 8 Ships on the board.",
  },
  fertile: {
    name: "Fertile",
    text: "At least 4 Settlements in each of 3 different systems.",
  },
  invasive: {
    name: "Invasive",
    text: "At least 2 Settlements on opponent home planets.",
  },
  primitive: {
    name: "Primitive",
    text: "Printed Tech values total at most 19 with 2–3 players, or 16 with 4–7. Sabotage is 0; exclude Lions' starting Tech.",
  },
  sprawling: {
    name: "Sprawling",
    text: "At least 8 Ships on the board.",
  },
  threatening: {
    name: "Threatening",
    text: "At least 3 Ships in opponent home systems.",
  },
  ubiquitous: {
    name: "Ubiquitous",
    text: "At least 2 Ships in each of at least 3 different systems.",
  },
  wealthy: {
    name: "Wealthy",
    text: "At least 7 Credits.",
  },
};
export const ANIMALS: Record<
  AnimalId,
  { name: string; text: string; slots: number }
> = {
  ants: {
    name: "Ants",
    text: "Start with one Settlement at home and two on your choice of opponent home planets.",
    slots: 0,
  },
  chameleons: {
    name: "Chameleons",
    text: "When doing an action, put a Reserve rocket on an unused printed action here to perform it instead. Each of the four slots can be used once per game.",
    slots: 4,
  },
  dolphins: {
    name: "Dolphins",
    text: "Add the Dolphin System bordering only your outer home: a sun, three size-1 planets and a warp gate.",
    slots: 0,
  },
  elephants: {
    name: "Elephants",
    text: "After an Event is selected, put a Reserve rocket on an empty slot to apply or ignore its effect for yourself. When another player selected Migration or Galactic Summit, you may resolve an additional full Event. Opting out of Migration keeps your Settlements fixed; opting out of Galactic Summit keeps your Ships fixed. Opting out of Cyber Attack restores normal ownership rules for your actions and tokens. Two uses per game. Excludes Ragnarök, Prophecy and Technological Singularity.",
    slots: 2,
  },
  hares: {
    name: "Hares",
    text: "MOVE INTO from up to two hexes away through a face-up intermediate system, respecting asteroid barriers. Movement Tech/Event exceptions still apply.",
    slots: 0,
  },
  lions: {
    name: "Lions",
    text: "Choose an exclusive starting Tech worth 6–10 and mark it with 3 rockets from your Reserve. Its immediate effect applies. It cannot be Sabotaged and scores one Tech point; its value is excluded from Bright/Primitive.",
    slots: 0,
  },
  minks: {
    name: "Minks",
    text: "When another player gains Credits from an Explore token, you may gain up to 3 Credits from your Reserve.",
    slots: 0,
  },
  newts: {
    name: "Newts",
    text: "Put a Reserve rocket on an empty slot to perform an action in another face-up system. Two uses per game. All your simultaneous actions resolve after every other player's actions, including ATTACK.",
    slots: 2,
  },
  pangolins: {
    name: "Pangolins",
    text: "After an opponent completes an ATTACK against you, you may add a Settlement from your Reserve in that system if there is capacity.",
    slots: 0,
  },
  rats: {
    name: "Rats",
    text: "Use 45 rockets and start with 4 Ships at home instead of 3.",
    slots: 0,
  },
  storks: {
    name: "Storks",
    text: "Start with 3 Ships at home and place 3 more in your choice of opponent home systems. Place Economy Reinforcements in any face-up systems, even without your Settlement.",
    slots: 0,
  },
  tortoises: {
    name: "Tortoises",
    text: "Five of your 40 rockets are sparkly blue and start in Reserve. Sparkly Ships cannot attack. Sparkly Ships and Settlements cannot be destroyed by ATTACK; other losses and removals still apply. Choose which rockets are sparkly during placement/spending.",
    slots: 0,
  },
};
export const OBJECTIVE_IDS = Object.keys(OBJECTIVES) as ObjectiveId[];
export const ANIMAL_IDS = Object.keys(ANIMALS) as AnimalId[];
export const expanded = (g: Game) => g.config.edition === "expansion";
const publishedTribes = (g: Game) => [EXPANSION_CONTENT, ELEVENTH_EXPANSION_CONTENT, TENTH_EXPANSION_CONTENT].includes(g.content);
/** Existing expansion records retain their original cards and rocket supply. */
export const revisedTribes = (g: Game) =>
  expanded(g) &&
  (g.content === PREVIOUS_EXPANSION_CONTENT ||
    g.content === THIRD_EXPANSION_CONTENT ||
    g.content === FOURTH_EXPANSION_CONTENT ||
    g.content === FIFTH_EXPANSION_CONTENT ||
    g.content === SIXTH_EXPANSION_CONTENT ||
    g.content === SEVENTH_EXPANSION_CONTENT ||
    g.content === EIGHTH_EXPANSION_CONTENT ||
    g.content === NINTH_EXPANSION_CONTENT ||
    publishedTribes(g));
export const thirdTribes = (g: Game) =>
  expanded(g) &&
  (g.content === THIRD_EXPANSION_CONTENT ||
    g.content === FOURTH_EXPANSION_CONTENT ||
    g.content === FIFTH_EXPANSION_CONTENT ||
    g.content === SIXTH_EXPANSION_CONTENT ||
    g.content === SEVENTH_EXPANSION_CONTENT ||
    g.content === EIGHTH_EXPANSION_CONTENT ||
    g.content === NINTH_EXPANSION_CONTENT ||
    publishedTribes(g));
export const fourthTribes = (g: Game) =>
  expanded(g) &&
  (g.content === FOURTH_EXPANSION_CONTENT ||
    g.content === FIFTH_EXPANSION_CONTENT ||
    g.content === SIXTH_EXPANSION_CONTENT ||
    g.content === SEVENTH_EXPANSION_CONTENT ||
    g.content === EIGHTH_EXPANSION_CONTENT ||
    g.content === NINTH_EXPANSION_CONTENT ||
    publishedTribes(g));
const uniformFleetObjectives = (g: Game) =>
  g.content === SEVENTH_EXPANSION_CONTENT ||
  g.content === EIGHTH_EXPANSION_CONTENT ||
  g.content === NINTH_EXPANSION_CONTENT ||
  publishedTribes(g);
const eighthTribes = (g: Game) =>
  expanded(g) &&
  (g.content === EIGHTH_EXPANSION_CONTENT ||
    g.content === NINTH_EXPANSION_CONTENT || publishedTribes(g));
const sixCreditWealthy = (g: Game) =>
  g.content === EIGHTH_EXPANSION_CONTENT || g.content === NINTH_EXPANSION_CONTENT;
/** Expansion.12 alone used the temporary duplicate-only Migration ruling. */
export const migrationOptOutAllowed = (g: Game) =>
  g.content !== EIGHTH_EXPANSION_CONTENT;
/** Migration copies the whole Event; selector eligibility is versioned separately. */
export const elephantMigrationCopies = (g: Game) =>
  eighthTribes(g) && g.activeEvent?.id === "event.migration";
export const fertileRequirements = (g: Game) => ({
  settlements:
    expanded(g) &&
    (g.content === SIXTH_EXPANSION_CONTENT ||
      g.content === SEVENTH_EXPANSION_CONTENT ||
      g.content === EIGHTH_EXPANSION_CONTENT ||
      g.content === NINTH_EXPANSION_CONTENT ||
      publishedTribes(g))
      ? 4
      : 3,
  systems:
    g.content === FOURTH_EXPANSION_CONTENT ||
    g.content === SIXTH_EXPANSION_CONTENT ||
    g.content === SEVENTH_EXPANSION_CONTENT ||
    g.content === EIGHTH_EXPANSION_CONTENT ||
    g.content === NINTH_EXPANSION_CONTENT ||
    publishedTribes(g)
      ? 3
      : 4,
});
const sixthObjectiveText: Partial<Record<ObjectiveId, string>> = {
  economical: "At most 6 Ships with 2–3 players, or 8 with 4–7.",
  sprawling: "At least 7 Ships with 2–3 players, or 10 with 4–7.",
};
const seventhObjectiveText: Partial<Record<ObjectiveId, string>> = {
  wealthy: "At least 7 Credits.",
};
const seventhAnimalText: Partial<Record<AnimalId, string>> = {
  elephants:
    "After an Event is selected, put a Reserve rocket on an empty slot to apply or ignore its effect for yourself. Two uses per game. Excludes Ragnarök, Cyber Attack, Galactic Summit, Prophecy and Technological Singularity.",
};
const eighthAnimalText: Partial<Record<AnimalId, string>> = {
  elephants:
    "After an Event is selected, put a Reserve rocket on an empty slot to apply or ignore its effect for yourself. For Migration, instead resolve an additional Migration: choose two face-up systems and redistribute all Settlements between them, even if you selected the Event. Two uses per game. Excludes Ragnarök, Cyber Attack, Galactic Summit, Prophecy and Technological Singularity.",
};
const thirdObjectiveText: Partial<Record<ObjectiveId, string>> = {
  threatening: "At least 4 Ships in opponent home systems.",
};
const thirdAnimalText: Partial<Record<AnimalId, string>> = {
  dolphins:
    "Add the Dolphin System bordering only your outer home: a sun, two size-1 planets and a warp gate.",
};
const previousObjectiveText: Partial<Record<ObjectiveId, string>> = {
  bright:
    "Printed Tech values total at least 25 with 2–3 players, or 20 with 4–7. Sabotage is 0; exclude Lions' starting Tech.",
  threatening: "At least 3 Ships in opponent home systems.",
};
const previousAnimalText: Partial<Record<AnimalId, string>> = {
  lions:
    "Choose an exclusive starting Tech worth 6–10. Its immediate effect applies. Reserve markers: 1 at value 6, 2 at 7–8, 3 at 9–10. Replace it randomly if it was in the starting Tech display. It cannot be Sabotaged and scores one Tech point; its value is excluded from Bright/Primitive.",
};
const oldObjectiveText: Partial<Record<ObjectiveId, string>> = {
  cautious: "At least 6 rockets remain in your Reserve.",
  primitive:
    "Printed Tech values total at most 20 with 2–3 players, or 16 with 4–7. Sabotage is 0; exclude Lions' starting Tech.",
  sprawling: "At least 7 Ships with 2 players, or 10 with 3–7.",
  threatening:
    "At least 2 Ships in opponent home systems with 2 players, or 3 with 3–7.",
  wealthy: "At least 10 Credits with 2 players, or 6 with 3–7.",
};
const oldAnimalText: Partial<Record<AnimalId, string>> = {
  dolphins:
    "Add the Dolphin System bordering only your outer home: three size-1 planets and a warp gate.",
  lions:
    "Choose an exclusive starting Tech worth 6–10. Its immediate effect applies. Reserve markers: 1 at value 6–7, 2 at 8–9, 3 at 10. It cannot be Sabotaged and scores one Tech point; its value is excluded from Bright/Primitive.",
  rats: "Use 50 rockets and start with 4 Ships at home instead of 3.",
  storks:
    "Place starting Ships and Economy Reinforcements in any face-up systems, even without your Settlement.",
};
export const objectiveText = (g: Game, id: ObjectiveId) =>
  (expanded(g) && id === "fertile"
    ? `At least ${fertileRequirements(g).settlements} Settlements in each of ${fertileRequirements(g).systems} different systems.`
    : false) ||
  (!revisedTribes(g) && oldObjectiveText[id]) ||
  (id === "wealthy" && sixCreditWealthy(g) && "At least 6 Credits left.") ||
  (!uniformFleetObjectives(g) && sixthObjectiveText[id]) ||
  (!eighthTribes(g) && seventhObjectiveText[id]) ||
  (!thirdTribes(g) && previousObjectiveText[id]) ||
  (!fourthTribes(g) && thirdObjectiveText[id]) ||
  OBJECTIVES[id].text;
const eleventhElephantText = "After an Event is selected, put a Reserve rocket on an empty slot to apply or ignore its effect for yourself. For Migration, either resolve an additional Migration by choosing two face-up systems and redistributing all Settlements between them when another player selected the Event, or keep your Settlements fixed while the rest of Migration proceeds. Two uses per game. Excludes Ragnarök, Cyber Attack, Galactic Summit, Prophecy and Technological Singularity.";
export const animalText = (g: Game, id: AnimalId) =>
  (id === "elephants" && g.content === ELEVENTH_EXPANSION_CONTENT && eleventhElephantText) ||
  (id === "elephants" && [NINTH_EXPANSION_CONTENT, TENTH_EXPANSION_CONTENT].includes(g.content) &&
    eleventhElephantText.replace("when another player selected the Event", "even if you selected the Event")) ||
  (!revisedTribes(g) && oldAnimalText[id]) ||
  (!thirdTribes(g) && previousAnimalText[id]) ||
  (!fourthTribes(g) && thirdAnimalText[id]) ||
  (g.content === EIGHTH_EXPANSION_CONTENT && eighthAnimalText[id]) ||
  (!publishedTribes(g) &&
    g.content !== NINTH_EXPANSION_CONTENT && seventhAnimalText[id]) ||
  ANIMALS[id].text;
export const hasAnimal = (g: Game, id: number, animal: AnimalId) =>
  expanded(g) && g.players[id]?.tribe?.animal === animal;
export const rocketSupply = (p: Player, g: Game) =>
  p.tribe?.animal === "rats" ? (revisedTribes(g) ? 45 : 50) : 40;
export const tribeName = (p: Player) =>
  p.tribe
    ? `${OBJECTIVES[p.tribe.objective].name} ${ANIMALS[p.tribe.animal].name}`
    : "Base game";
export const sparklyAt = (p: Player, zone: string) => p.sparkly?.[zone] ?? 0;
export const ordinaryShips = (g: Game, id: number, system: string) =>
  (g.systems.find((s) => s.id === system)?.ships[id] ?? 0) -
  sparklyAt(g.players[id], `ships:${system}`);
export function printedTechValue(p: Player) {
  return p.techs.reduce(
    (n, id) =>
      n +
      (id === p.tribe?.lionTech
        ? 0
        : typeof CARD_MAP[id]?.cost === "number"
          ? Number(CARD_MAP[id].cost)
          : 0),
    0,
  );
}
export function objectiveProgress(g: Game, id = g.turn) {
  const p = g.players[id],
    objective = p.tribe?.objective;
  if (!objective)
    return { met: false, current: 0, target: 1, label: "Base game" };
  const planets = g.systems
    .flatMap((s) => s.planets)
    .filter((q) => !q.blocked && q.owners[id] > 0);
  const ships = g.systems.reduce((n, s) => n + s.ships[id], 0);
  const enemyHomes = new Set(
    g.players.filter((q) => q.id !== id && q.home).map((q) => q.home),
  );
  let current = 0,
    target = 1,
    met = false;
  switch (objective) {
    case "amicable":
      current = planets.filter((q) =>
        q.owners.some((n, other) => other !== id && n > 0),
      ).length;
      target = 11;
      met = current >= target;
      break;
    case "bright":
      current = printedTechValue(p);
      target = g.players.length <= 3 ? (thirdTribes(g) ? 24 : 25) : 20;
      met = current >= target;
      break;
    case "cautious":
      current = p.reserve;
      target = revisedTribes(g) ? 5 : 6;
      met = current >= target;
      break;
    case "diverse": {
      const one = planets.filter((q) => q.capacity === 1).length,
        two = planets.filter((q) => q.capacity === 2).length,
        three = planets.filter((q) => q.capacity === 3).length;
      current = Math.min(2, one) + Math.min(2, two) + Math.min(1, three);
      target = 5;
      met = one >= 2 && two >= 2 && three >= 1;
      break;
    }
    case "economical":
      current = ships;
      target = uniformFleetObjectives(g) ? 8 : g.players.length <= 3 ? 6 : 8;
      met = current <= target;
      break;
    case "fertile": {
      const requirement = fertileRequirements(g);
      current = g.systems.filter(
        (s) =>
          s.planets.reduce((n, q) => n + q.owners[id], 0) >=
          requirement.settlements,
      ).length;
      target = requirement.systems;
      met = current >= target;
      break;
    }
    case "invasive":
      current = g.systems
        .filter((s) => enemyHomes.has(s.id))
        .flatMap((s) => s.planets)
        .filter((q) => q.home)
        .reduce((n, q) => n + q.owners[id], 0);
      target = 2;
      met = current >= target;
      break;
    case "primitive":
      current = printedTechValue(p);
      target = g.players.length <= 3 ? (revisedTribes(g) ? 19 : 20) : 16;
      met = current <= target;
      break;
    case "sprawling":
      current = ships;
      target =
        uniformFleetObjectives(g)
          ? 8
          : g.players.length <= (revisedTribes(g) ? 3 : 2)
            ? 7
            : 10;
      met = current >= target;
      break;
    case "threatening":
      current = g.systems
        .filter((s) => enemyHomes.has(s.id))
        .reduce((n, s) => n + s.ships[id], 0);
      target = fourthTribes(g)
        ? 3
        : thirdTribes(g)
          ? 4
          : !revisedTribes(g) && g.players.length === 2
            ? 2
            : 3;
      met = current >= target;
      break;
    case "ubiquitous":
      current = g.systems.filter((s) => s.ships[id] >= 2).length;
      target = 3;
      met = current >= target;
      break;
    case "wealthy":
      current = p.credits;
      target =
        sixCreditWealthy(g)
          ? 6
          : revisedTribes(g)
            ? 7
            : g.players.length === 2
              ? 10
              : 6;
      met = current >= target;
      break;
  }
  return { met, current, target, label: objectiveText(g, objective) };
}
