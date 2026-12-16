import type { Command, Game } from "./types.js";
import { elephantEventModes } from "./events.js";
import { elephantMigrationCopies, migrationOptOutAllowed } from "./tribes.js";
import { migrationPlan } from "./migration.js";
import {
  afterActionHooks, beforeActionHooks, canMove, canSoylent,
  eventTechOptions, hasTech, settlementSpace,
} from "./engine.js";

type Mode = "apply" | "ignore";
const globalEvents = new Set([
  "ammo-shortage", "black-cloud", "ceasefire", "communist-decree", "cyber-attack",
  "earth-first", "economic-boom", "famine", "gravitational-lensing", "luddite-decree",
  "politics", "recession", "turtling",
]);
const optionalBenefits = new Set([
  "all-your-base", "capital-injection", "consolidation", "hive-mind",
  "multicultural-tension", "scrambler", "stealth-invasion", "vorsprung",
]);
const ownerBenefits = new Set([...optionalBenefits, "el-mayarah", "flexibility", "spacetime-rip"]);
const descriptions: Record<string, { apply: string; ignore: string }> = {
  "all-your-base": { apply:"Receive your own free MOVE INTO action.", ignore:"Skip your free MOVE INTO action; the other players’ actions still happen." },
  alliance: { apply:"Choose another player who cannot ATTACK you this round.", ignore:"Alliance will neither restrict your attacks nor protect you. Other players’ Alliance restrictions remain." },
  "ammo-shortage": { apply:"This already applies to everyone. Opting in adds no effect.", ignore:"Your attacks retain their normal Ship damage: two opposing Ships per sacrifice, or three with Death Sun. Settlement damage stays normal." },
  "black-cloud": { apply:"This already applies to everyone. Opting in adds no effect.", ignore:"Your ATTACK actions may target Ships as well as Settlements." },
  "capital-injection": { apply:"Gain up to ten Credits from your Reserve after paying for Elephants.", ignore:"Skip your Credit reward." },
  ceasefire: { apply:"This already applies to everyone. Opting in adds no effect.", ignore:"You may perform ATTACK instead of being forced to Invest it." },
  "communist-decree": { apply:"This already applies to everyone. Opting in adds no effect.", ignore:"Keep your Credits and skip the three-Credit reward." },
  consolidation: { apply:"Receive your own free SETTLE action.", ignore:"Skip your free SETTLE action." },
  "cyber-attack": { apply:"Cyber Attack already applies to you. Opting in adds no effect.", ignore:"Resolve only your own top action tokens. Other players cannot resolve your action tokens." },
  "earth-first": { apply:"This already applies to everyone. Opting in adds no effect.", ignore:"Your first PLAN token need not go home. Your home has ordinary Disruptor restrictions." },
  "economic-boom": { apply:"Your investments already receive two rockets. Opting in adds no effect.", ignore:"Your investments receive the normal one rocket instead of two." },
  "el-mayarah": { apply:"Your shared planets produce double during your PRODUCE actions this round.", ignore:"Your production uses the ordinary rule." },
  famine: { apply:"This already applies to everyone. Opting in adds no effect.", ignore:"Keep your Settlements in your home system instead of returning half, rounded up, to Reserve." },
  flexibility: { apply:"Choose the action you perform independently of the action-board slot this round.", ignore:"Your action slots follow their normal rules." },
  "galactic-summit": { apply:"Choose a non-home system for your additional Galactic Summit and gather all unprotected Ships there. Resolve in player order. This is not a MOVE INTO action.", ignore:"Your Ships stay where they are while the other Ships are gathered. If you selected the Event, you still choose where the other Ships go." },
  "gravitational-lensing": { apply:"This already applies to everyone. Opting in adds no effect.", ignore:"Your movement again respects asteroid belts and may use warps." },
  "hive-mind": { apply:"Gain one Ship per shared planet across all systems, limited by Reserve. This does not trigger PRODUCE Techs.", ignore:"Skip your Ship rewards." },
  "luddite-decree": { apply:"This already applies to everyone. Opting in adds no effect.", ignore:"Your Techs remain active." },
  migration: { apply:"Choose your own two face-up systems and redistribute all players’ Settlements between them, preserving ownership totals and capacity, in an additional Migration.", ignore:"Your Settlements stay fixed while the other Settlements may be redistributed. If you selected the Event, you still carry out the ordinary Migration." },
  "multicultural-tension": { apply:"Place one Settlement from Reserve on any opponent’s home planet, if capacity allows.", ignore:"Skip your Settlement reward." },
  politics: { apply:"This already applies to everyone. Opting in adds no effect.", ignore:"Keep all four action slots available instead of blocking one." },
  recession: { apply:"This already applies to everyone. Opting in adds no effect.", ignore:"You may perform PRODUCE instead of being forced to Invest it." },
  scrambler: { apply:"Receive your own optional stack flip at the end of PLAN.", ignore:"Skip your own flip. Other players’ flips can still affect your tokens." },
  "spacetime-rip": { apply:"All systems count as adjacent for your MOVE INTO actions this round.", ignore:"Your movement uses its normal adjacency rules." },
  "stealth-invasion": { apply:"Place up to three Ships from Reserve in face-up systems.", ignore:"Skip your Ship reward." },
  turtling: { apply:"This already applies to everyone. Opting in adds no effect.", ignore:"Keep your Credits and skip the home-system Ship reward." },
  vorsprung: { apply:"Claim an available Tech worth up to six, excluding Sabotage, using a Reserve rocket to mark ownership.", ignore:"Skip your free Tech claim." },
};

/** Public descriptions shared by the local UI and server confirmation checks. */
export function elephantEffectSummary(g: Game, mode: Mode): string {
  const key = g.activeEvent!.id.slice(6);
  if (key === "migration" && !elephantMigrationCopies(g))
    return mode === "apply" ? "Receive your own Migration choice." : "Skip your Migration choice.";
  return descriptions[key]?.[mode] ?? "Use the Event’s normal effect for this player.";
}

/** Warn from public facts; conditional round effects may still become useful later. */
export function elephantNoEffect(g: Game, mode: Mode, owner = g.turn): string | null {
  if (!g.activeEvent || !elephantEventModes(g, owner).includes(mode)) return null;
  const key = g.activeEvent.id.slice(6), p = g.players[owner], selector = g.activeEvent.owner === owner;
  if (key === "migration" && mode === "ignore" && !migrationOptOutAllowed(g)) return null;
  if (mode === "apply" && (globalEvents.has(key) ||
      (selector && !(key === "migration" && elephantMigrationCopies(g)))))
    return "The Event already applies to you under the normal rules. Opting in provides no additional effect.";
  if (mode === "ignore" && !selector && ownerBenefits.has(key))
    return "The normal Event gives this benefit to its selecting player. You are not receiving it, so opting out changes no effect for you.";
  if (mode === "ignore" && selector && optionalBenefits.has(key))
    return "You can already decline this optional Event benefit without spending an Elephant slot. Opting out adds no benefit.";
  const shared = g.systems.filter(s => s.revealed).flatMap(s => s.planets)
    .filter(q => q.owners[owner] > 0 && q.owners.some((n,id) => id !== owner && n > 0)).length;
  if (key === "hive-mind" && !shared)
    return "You currently have no shared planets, so Hive Mind provides no Ships for you.";
  if (mode === "ignore" && key === "famine" && !g.systems.find(s => s.id === p.home)?.planets.some(q => q.owners[owner] > 0))
    return "You have no Settlements in your home system for Famine to remove.";
  if (mode === "ignore" && key === "migration" && !g.systems.filter(s=>s.revealed).some(s=>s.planets.some(q=>q.owners[owner]>0)))
    return "You have no Settlements to keep fixed during Migration.";
  const movable = g.players.filter(other => !g.activeEvent?.ignore?.includes(other.id));
  if (key === "galactic-summit") {
    if (mode === "ignore" && !g.systems.some(s=>s.ships[owner]>0))
      return "You have no Ships for Galactic Summit to relocate.";
    if (mode === "apply") {
      const destinations = g.systems.filter(s=>!s.revealed || !s.planets.some(q=>q.home));
      if (!destinations.length || !g.systems.some(s=>movable.some(other=>s.ships[other.id]>0)))
        return "There are no movable Ships or legal non-home destinations for an additional Galactic Summit.";
      if (destinations.length === 1 && !g.systems.some(s=>s.id!==destinations[0].id && movable.some(other=>s.ships[other.id]>0)))
        return "All movable Ships are already in the only legal destination, so an additional Galactic Summit changes nothing.";
    }
  }
  if (mode !== "apply") return null;
  // Paying for the power consumes a rocket before any of its rewards resolve.
  const reserve = Math.max(0, p.reserve - 1) + (hasTech(g, owner, "flexible-economy") ? p.credits : 0);
  const view: Game = { ...g, turn:owner, players:g.players.map(other=>other.id===owner ? {...other,reserve} : other) };
  if (["capital-injection", "hive-mind", "multicultural-tension", "stealth-invasion", "vorsprung"].includes(key) && !reserve)
    return "After paying for Elephants, your Reserve would be empty, so this benefit currently cannot place or award a rocket.";
  if (key === "multicultural-tension" && !view.players.some(other=>other.id!==owner && view.systems.find(s=>s.id===other.home)?.planets.some(q=>q.home && settlementSpace(view,q)>0)))
    return "There is no space for your Settlement on any opponent’s home planet.";
  if (key === "vorsprung" && !eventTechOptions(view).length)
    return "There is no available Tech you can claim with Vorsprung.";
  if (["all-your-base", "consolidation"].includes(key) && !reserve) {
    const action = key === "consolidation" ? "settle" : "move";
    if (beforeActionHooks(view,action).length || afterActionHooks(view,action).length) return null;
    const sources=view.systems.filter(s=>s.revealed && s.ships[owner]>0);
    const useful=action==="settle"
      ? sources.some(s=>s.planets.some(q=>!q.blocked && settlementSpace(view,q)>0) || canSoylent(view,s))
      : sources.some(from=>view.systems.some(to=>to.id!==from.id && (!to.revealed || canMove(view,owner,from,to))));
    if (!useful) return "There is currently no useful action or action Tech effect, and no Reserve rocket to Invest with this free action.";
  }
  return null;
}

/** A paid extra choice can also become empty after the normal Event resolves. */
export function elephantChoiceNoEffect(g: Game, command: Command): string | null {
  if (g.players[g.turn].tribe?.animal !== "elephants" || !g.activeEvent?.apply?.includes(g.turn)) return null;
  const key = g.activeEvent.id.slice(6);
  if (command.type === "scramble" && g.pending?.kind === "scrambler") {
    if (command.skip) return "You are declining the stack flip you bought with Elephants.";
    const tokens = g.systems.find(s => s.id === command.system)?.tokens;
    if (tokens?.length && tokens.every((owner, i) => owner === tokens[tokens.length - 1 - i]))
      return "Flipping this stack leaves its player order unchanged.";
    return null;
  }
  if (command.type !== "eventChoice" || g.pending?.kind !== "eventChoice") return null;
  if (command.skip) return "You are declining the additional Event effect you bought with Elephants.";
  if (key === "capital-injection" && command.amount === 0)
    return "You selected zero Credits for your additional Capital Injection.";
  if (key === "stealth-invasion" && !Object.values(command.ships ?? {}).some(n => n > 0))
    return "You selected no Ships for your additional Stealth Invasion.";
  if (key === "galactic-summit" && g.systems.some(s => s.id === command.system) &&
      !g.systems.some(s => s.id !== command.system && s.ships.some((n, owner) => n > 0 && !g.activeEvent?.ignore?.includes(owner))))
    return "All unprotected Ships are already in this system. Your additional Galactic Summit moves no Ships.";
  if (key === "multicultural-tension") {
    const planet = g.systems.find(s => s.id === command.system)?.planets.find(q => q.home);
    if (planet && settlementSpace(g, planet) === 0)
      return "The selected home planet has no capacity for your additional Settlement.";
  }
  if (key === "migration") {
    try {
      const plan = migrationPlan(g, command.systems ?? [command.system!], command.settlements);
      if (plan.systems.every(s => s.planets.every(q => q.owners.every((n, owner) => plan.placements[q.id][owner] === n))))
        return "This additional Migration leaves every Settlement in its current location.";
    } catch { /* Invalid drafts receive the engine's normal validation message. */ }
  }
  return null;
}
