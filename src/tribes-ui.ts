import { ACTION_LABELS, ART, CARD_MAP } from "./content.js";
import {
  ANIMALS,
  OBJECTIVES,
  expanded,
  objectiveProgress,
  tribeName,
  objectiveText,
  animalText,
  revisedTribes,
  thirdTribes,
  elephantMigrationCopies,
  migrationOptOutAllowed,
} from "./tribes.js";
import {
  dolphinOptions,
  lionTechOptions,
  storkSetupSystems,
} from "./expansion-engine.js";
import { settlementSpace, nameOf, system } from "./engine.js";
import { escape } from "./html.js";
import { sparklyZoneName } from "./sparkly.js";
import { elephantEventModes, revisedEventChoices } from "./events.js";
import type { Action, ActionChoices, Command, Game } from "./types.js";
export interface ExpansionDraft {
  power?: ActionChoices["power"];
  animal?: Extract<Command, { type: "animal" }>;
  sparkly?: Record<string, number>;
}
const button = (text: string, action: string, extra = "", disabled = false) =>
  `<button type="button" class="secondary" data-action="${action}" ${extra} ${disabled ? "disabled" : ""}>${text}</button>`;
export function tribesPanel(g: Game, viewer = g.turn) {
  if (!expanded(g)) return "";
  const players = [
    g.players[viewer],
    ...g.players.filter((p) => p.id !== viewer),
  ];
  return `<details class="tribes" data-keep="tribes"><summary>Tribes</summary>${players
    .map((p) => {
      const t = p.tribe!,
        progress = objectiveProgress(g, p.id),
        a = ANIMALS[t.animal];
      return `<article class="tribe-card"><h3>${escape(p.name)} · ${tribeName(p)}</h3><p><strong>${OBJECTIVES[t.objective].name} · +3 Objective points</strong><br>${escape(objectiveText(g, t.objective))}</p><p class="objective-progress">${progress.current} / ${progress.target} · ${progress.met ? "Criterion currently met" : "Criterion not yet met"}${g.phase === "finished" ? ` · ${progress.met ? 3 : 0} Objective points` : ""}</p><p><strong>${a.name}</strong><br>${escape(animalText(g, t.animal))}</p>${p.tribe?.animal === "elephants" && g.activeEvent && (g.activeEvent.apply?.includes(p.id) || g.activeEvent.ignore?.includes(p.id)) ? `<p>Elephants: ${escape(CARD_MAP[g.activeEvent.id].title)} ${elephantMigrationCopies(g) ? g.activeEvent.ignore?.includes(p.id) ? "keeps Settlements fixed for" : "has an additional full resolution for" : g.activeEvent.ignore?.includes(p.id) ? "is ignored for" : "applies to"} ${escape(p.name)}.</p>` : ""}${a.slots ? `<p>${t.tokens}/${a.slots} slots spent for this game${t.actions.length ? ` · ${t.actions.map((a) => ACTION_LABELS[a]).join(", ")}` : ""}</p>` : ""}${t.lionTech ? `<p>Exclusive Tech: ${escape(CARD_MAP[t.lionTech].title)} · ${t.lionMarkers} ownership rockets</p>` : ""}${
        p.sparkly
          ? `<p class="sparkly-key">✦ Sparkly blue rockets: ${Object.entries(
              p.sparkly,
            )
              .map(([z, n]) => `${n} ${escape(sparklyZoneName(g, z))}`)
              .join(" · ")}</p>`
          : ""
      }</article>`;
    })
    .join("")}</details>`;
}
export function tribeIntro(g: Game) {
  const p = g.pending;
  if (p?.kind !== "ack" || p.after.kind !== "tribeIntro") return "";
  const own = g.players[g.turn];
  const description = (id: number) => {
    const t = g.players[id].tribe!;
    const power =
      t.animal === "dolphins" && g.config.dolphinPlacement === "random"
        ? `The Dolphin System is automatically placed in a random valid location bordering only your home. It has ${g.config.dolphinArtwork === "two-planets" ? "two" : "three"} size-1 planets and a warp gate.`
        : animalText(g, t.animal);
    return `<p><strong>Endgame objective:</strong> ${escape(objectiveText(g, t.objective))} +3 points if met when the game ends.</p><p><strong>Power:</strong> ${escape(power)}</p>`;
  };
  return `<div class="modal-scrim"><section class="modal tribe-intro" role="dialog" aria-modal="true" aria-label="Your Tribe"><h2>${escape(own.name)} · ${escape(p.title)}</h2><p>These cards are public for the whole game.</p>${description(own.id)}<h3>Other Tribes</h3>${g.players
    .filter((q) => q.id !== own.id)
    .map(
      (q) =>
        `<h4>${escape(q.name)} · ${escape(tribeName(q))}</h4>${description(q.id)}`,
    )
    .join("")}${button("Continue to setup", "acknowledge")}</section></div>`;
}
export function animalPanel(
  g: Game,
  draft: ExpansionDraft,
  illustrate: (s: Game["systems"][number], index?: number) => string,
) {
  const pending = g.pending,
    p = g.players[g.turn];
  if (pending?.kind === "sparkly") {
    draft.sparkly ??= { ...p.sparkly };
    const total = Object.values(draft.sparkly).reduce((a, b) => a + b, 0);
    return `<section class="console sparkly-choice"><h2>Tortoises · choose your rockets</h2><p>The move is committed. Choose which physical rockets are sparkly blue. They resist ATTACK and cannot attack; other losses still apply.</p><p><strong>${total} / 5 sparkly rockets assigned</strong></p>${Object.entries(
      pending.bounds,
    )
      .filter(([, v]) => v.min < v.max)
      .map(
        ([z, v]) =>
          `<div class="quantity-row"><label class="quantity-label" for="sparkly-${z}">${escape(sparklyZoneName(g, z))}</label><span class="quantity-stepper">${button("−", "step-number", `data-delta="-1" aria-label="Decrease sparkly ${escape(sparklyZoneName(g, z))}"`, (draft.sparkly![z] ?? 0) <= v.min)}<input id="sparkly-${z}" inputmode="numeric" type="number" min="${v.min}" max="${v.max}" value="${draft.sparkly![z] ?? 0}" data-sparkly-zone="${z}" aria-label="Sparkly ${escape(sparklyZoneName(g, z))}">${button("+", "step-number", `data-delta="1" aria-label="Increase sparkly ${escape(sparklyZoneName(g, z))}"`, (draft.sparkly![z] ?? 0) >= v.max)}</span></div>`,
      )
      .join(
        "",
      )}${button("Confirm sparkly rockets", "commit-sparkly", "", total !== 5)}</section>`;
  }
  if (pending?.kind !== "animal") return null;
  const a = ANIMALS[pending.animal],
    choice = (draft.animal ??= { type: "animal" });
  let body = "";
  if (pending.stage === "setup") {
    if (pending.animal === "ants") {
      const options = g.systems
        .filter((s) => g.players.some((q) => q.id !== p.id && q.home === s.id))
        .flatMap((s) =>
          s.planets.map((q, i) => ({ s, q, i })).filter(({ q }) => q.home),
        );
      body = `<p>Place your two remaining starting Settlements, one at a time, on opponent home planets.</p><div class="feature-options" data-preserve-scroll="animal-targets-${g.revision}">${options.map(({ s, q, i }) => button(`${illustrate(s, i)}${escape(nameOf(s))}`, "animal-target", `data-system-id="${s.id}" data-planet="${q.id}" aria-pressed="${choice.planet === q.id}"`)).join("")}</div>${button("Place one Settlement", "commit-animal", "", !choice.planet)}`;
    }
    if (pending.animal === "dolphins")
      body = `<p>Choose where to add your Dolphin System. It must border only your home.</p><div class="feature-options" data-preserve-scroll="animal-targets-${g.revision}">${dolphinOptions(
        g,
      )
        .map((o) =>
          button(
            `Dolphin System at ${o.q}, ${o.r}`,
            "animal-dolphin",
            `data-q="${o.q}" data-r="${o.r}"`,
          ),
        )
        .join("")}</div>`;
    if (pending.animal === "lions")
      body = `<p>Choose an exclusive starting Tech. Its immediate effect applies.${thirdTribes(g) ? " Mark it with 3 rockets from your Reserve." : ""}</p><div class="feature-options lion-techs">${lionTechOptions(
        g,
      )
        .sort((a, b) => Number(CARD_MAP[a].cost) - Number(CARD_MAP[b].cost))
        .map((id) =>
          button(
            `<img src="${ART.cards[id].image}" width="90" height="146" loading="lazy" alt=""><span>${escape(CARD_MAP[id].title)} · ${CARD_MAP[id].cost}</span>`,
            "animal-tech",
            `data-tech="${id}" aria-pressed="${choice.tech === id}"`,
          ),
        )
        .join(
          "",
        )}</div>${choice.tech ? `<p>${escape(CARD_MAP[choice.tech].text)}</p>` : ""}${button("Claim starting Tech", "commit-animal", "", !choice.tech)}`;
    if (pending.animal === "storks") {
      const options = storkSetupSystems(g);
      choice.ships ??= { [options[0].id]: 3 };
      const total = Object.values(choice.ships).reduce((a, b) => a + b, 0);
      body = `<p>${revisedTribes(g) ? "You have 3 Ships at home. Allocate exactly 3 additional Ships among opponent home systems." : "Allocate exactly 3 starting Ships among any face-up systems."}</p>${options
        .map(
          (s) =>
            `<label class="quantity-row">${escape(nameOf(s))}<input type="number" min="0" max="3" value="${choice.ships![s.id] ?? 0}" data-animal-ships="${s.id}" aria-label="Starting Ships in ${escape(nameOf(s))}"></label>`,
        )
        .join(
          "",
        )}<p>${total}/3 Ships allocated</p>${button("Confirm starting Ships", "commit-animal", "", total !== 3)}`;
    }
  } else if (pending.stage === "event") {
    const migration = elephantMigrationCopies(g),
      protection = migration && migrationOptOutAllowed(g),
      canApply = elephantEventModes(g).includes("apply");
    body = `<p>${escape(CARD_MAP[g.activeEvent!.id].title)}: ${escape(CARD_MAP[g.activeEvent!.id].text)}</p><p>Spend one Reserve rocket on an empty card slot, or keep the normal Event rules. ${2 - p.tribe!.tokens} slots remain for this game.</p>${!canApply ? "<p>You selected this Event, so its normal effect already applies to you. You may still opt out.</p>" : ""}${migration && canApply ? `<p>Resolve an additional Migration: choose your own two face-up systems and redistribute all players' Settlements between them, preserving each player's total and planet capacity. Resolve in player order. ${revisedEventChoices(g) ? "This is available when another player selected the Event." : "This is extra even if you selected the Event."} ${protection ? "Alternatively, keep your Settlements fixed while other Settlements can still be redistributed." : "Your Settlements have no special protection."}</p>` : ""}${canApply ? button(migration ? "Resolve an additional Migration" : "Apply the Event to me", "animal-mode", 'data-mode="apply"', p.reserve === 0) : ""}${migration && protection && !canApply ? "<p>Your Settlements stay on their current planets while the normal Migration redistributes the other players’ Settlements.</p>" : ""}${migration && !protection ? "" : button(protection ? "Keep my Settlements fixed" : "Ignore the Event for me", "animal-mode", 'data-mode="ignore"', p.reserve === 0)}${button(migration ? "Don't use Elephants" : "Use normal Event rules", "animal-mode", 'data-mode="normal"')}`;
  } else if (pending.stage === "reward") {
    if (pending.animal === "minks")
      body = `<p>Another player gained Explore Credits. Gain up to 3 Credits from your Reserve.</p><label>Credits <input type="number" min="0" max="3" value="${choice.amount ?? Math.min(3, p.reserve)}" data-animal-amount aria-label="Minks Credits"></label>${button("Confirm Credits", "commit-animal")}${button("Decline", "skip-animal")}`;
    else {
      const s = system(g, pending.system!);
      body = `<p>After the opponent’s ATTACK, add one Settlement from Reserve in ${escape(nameOf(s))}, if capacity allows.</p><div class="feature-options" data-preserve-scroll="animal-targets-${g.revision}">${s.planets.map((q, i) => button(illustrate(s, i), "animal-target", `data-system-id="${s.id}" data-planet="${q.id}" aria-pressed="${choice.planet === q.id}"`, settlementSpace(g, q, p.id) <= 0)).join("")}</div>${button("Place Settlement", "commit-animal", "", !choice.planet || p.reserve === 0)}${button("Decline", "skip-animal")}`;
    }
  } else if (pending.stage === "action") {
    if (pending.animal === "chameleons")
      body = `<p>Replace this free ${ACTION_LABELS[pending.action!]} using an unused Chameleon slot?</p>${(
        Object.keys(ACTION_LABELS) as Action[]
      )
        .filter((a) => !p.tribe!.actions.includes(a))
        .map((a) =>
          button(ACTION_LABELS[a], "animal-action", `data-kind="${a}"`),
        )
        .join("")}`;
    else
      body = `<p>Redirect this free action to a different face-up system?</p><div class="feature-options" data-preserve-scroll="animal-targets-${g.revision}">${g.systems
        .filter((s) => s.revealed && s.id !== pending.system)
        .map((s) =>
          button(
            `${illustrate(s)}${escape(nameOf(s))}`,
            "animal-target",
            `data-system-id="${s.id}" aria-pressed="${choice.system === s.id}"`,
          ),
        )
        .join(
          "",
        )}</div>${button("Redirect action", "commit-animal", "", !choice.system)}`;
    body += button("Keep the original action", "skip-animal");
  }
  return `<section class="console animal-decision"><h2>${a.name}</h2>${body}</section>`;
}
export function animalActionControls(
  g: Game,
  draft: ExpansionDraft,
  active: string,
) {
  const p = g.players[g.turn],
    a = p.tribe?.animal;
  if (!expanded(g) || !a || !["chameleons", "newts"].includes(a) || !p.reserve)
    return "";
  if (a === "chameleons" && g.config.actionMode === "simultaneous") return "";
  if (a === "chameleons" && p.tribe!.actions.length < 4)
    return `<label>Chameleons · use a card slot <select data-power="action"><option value="">Keep the normal action</option>${(
      Object.keys(ACTION_LABELS) as Action[]
    )
      .filter((a) => !p.tribe!.actions.includes(a))
      .map(
        (a) =>
          `<option value="${a}" ${draft.power?.action === a ? "selected" : ""}>${ACTION_LABELS[a]}</option>`,
      )
      .join(
        "",
      )}</select></label><small>Costs one Reserve rocket; each slot is available once per game.</small>`;
  if (a === "newts" && p.tribe!.tokens < 2)
    return `<label>Newts · use a card slot <select data-power="system"><option value="">Keep the original system</option>${g.systems
      .filter((s) => s.revealed && s.id !== active)
      .map(
        (s) =>
          `<option value="${s.id}" ${draft.power?.system === s.id ? "selected" : ""}>${escape(nameOf(s))}</option>`,
      )
      .join(
        "",
      )}</select></label><small>Costs one Reserve rocket; ${2 - p.tribe!.tokens} uses remain.</small>`;
  return "";
}
