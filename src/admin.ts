import { escape } from "./html.js";
import type { RoomRecord } from "./online/store.js";
import type { Score, System } from "./types.js";

type Tab = "games" | "subscribers" | "feedback" | "changelog" | "audit";
interface GameRow {
  id: string;
  status: string;
  completed: boolean;
  updatedAt: number;
  createdAt: number;
  startedAt: number | null;
  endedAt: number | null;
  release: string | null;
  phase: string;
  round: number;
  scoreLabel: string;
  endReason: string;
  application: { version: string; commit: string } | null;
  players: { id: number; name: string; forfeited: boolean }[];
  scores: Score[];
  winners: number[];
  settings: RoomRecord["settings"];
}
interface GameDetail extends GameRow {
  record: RoomRecord;
  board: (System & { name: string; image: string | null })[];
  cards: Record<string, string>;
}
type Row = Record<string, unknown>;
const date = (value: unknown) =>
  value ? new Date(Number(value)).toLocaleString() : "—";
const button = (label: string, action: string, extra = "") =>
  `<button type="button" data-admin-action="${action}" ${extra}>${label}</button>`;

export function mountAdministration(
  root: HTMLElement,
  fetcher: typeof fetch = fetch,
) {
  let tab: Tab = "games",
    offset = 0,
    more = false,
    busy = false,
    error = "",
    token = "",
    signedIn = false;
  let items: unknown[] = [],
    detail: GameDetail | null = null,
    destroyed = false;
  let release: { version: string; commit: string; changelog: string } | null =
    null;
  let filters: Record<string, string> = {},
    method = "chatgpt";
  const document = root.ownerDocument;
  const headers = (): Record<string, string> =>
    token ? { Authorization: `Bearer ${token}` } : {};
  async function request(path: string, body?: unknown): Promise<Response> {
    const response = await fetcher(`/api/admin/${path}`, {
      credentials: "same-origin",
      cache: "no-store",
      method: body ? "POST" : "GET",
      headers: {
        ...headers(),
        ...(body
          ? { "Content-Type": "application/json", "X-Space-Force-Admin": "1" }
          : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (response.status === 401 || response.status === 403) signedIn = false;
    if (!response.ok) {
      const data = await response.json();
      throw Error(data.error ?? "This request could not be completed.");
    }
    return response;
  }
  const query = () =>
    new URLSearchParams({ ...filters, offset: String(offset) }).toString();
  function login() {
    root.innerHTML = `<main class="admin-shell"><header><a class="wordmark" href="/">SPACE FORCE</a><h1>Private administration</h1></header>${error ? `<p role="alert" class="error">${escape(error)}</p>` : ""}<section class="panel"><h2>Owner sign-in</h2><p>Sign in with the ChatGPT account that owns this site.</p><a class="primary" target="_top" href="/signin-with-chatgpt?returnTo=%2Fadmin%2F">Sign in with ChatGPT</a><details><summary>Self-hosted server access</summary><form id="admin-login"><label>Operator access token<input type="password" name="token" autocomplete="off" required minlength="32"/></label><button type="submit">Sign in</button></form></details></section></main>`;
  }
  function filtersMarkup() {
    const select = (key: string, label: string, values: [string, string][]) =>
      `<label>${label}<select name="${key}">${values.map(([value, text]) => `<option value="${value}" ${filters[key] === value ? "selected" : ""}>${text}</option>`).join("")}</select></label>`;
    if (tab === "games")
      return `<form class="filters" id="admin-filters"><label>Game ID or player<input name="q" maxlength="100" value="${escape(filters.q)}"/></label>${select(
        "status",
        "Status",
        [
          ["", "All"],
          ["waiting", "Waiting"],
          ["playing", "In progress"],
          ["finished", "Finished"],
        ],
      )}${select("format", "Play mode", [
        ["", "All"],
        ["live", "Live"],
        ["async", "Asynchronous"],
      ])}${select("players", "Players", [["", "All"], ...Array.from({ length: 6 }, (_, i) => [String(i + 2), String(i + 2)] as [string, string])])}<label>Engine release<input name="release" maxlength="40" placeholder="Any release" value="${escape(filters.release)}"/></label><label>Activity from (UTC)<input type="date" name="from" value="${escape(filters.from)}"/></label><label>Activity to (UTC)<input type="date" name="to" value="${escape(filters.to)}"/></label><button type="submit">Apply filters</button></form>`;
    if (tab === "subscribers")
      return `<form class="filters" id="admin-filters">${select(
        "status",
        "Subscription status",
        [
          ["active", "Active consent"],
          ["withdrawn", "Withdrawn"],
          ["deleted", "Deleted details"],
          ["all", "All"],
        ],
      )}<button type="submit">Apply filter</button></form>`;
    if (tab === "feedback")
      return `<form class="filters" id="admin-filters">${select(
        "status",
        "Status",
        [
          ["new", "New"],
          ["reviewing", "Reviewing"],
          ["resolved", "Resolved"],
          ["all", "All"],
        ],
      )}<button type="submit">Apply filter</button></form>`;
    return "";
  }
  function games() {
    return `<p>Online records include private and public rooms. Local pass-and-play records remain on players’ devices. Unfinished games show provisional position scores.</p><div class="table-scroll"><table><thead><tr><th>Game</th><th>Players</th><th>Status</th><th>Mode</th><th>Activity</th><th>Release</th><th></th></tr></thead><tbody>${(items as GameRow[]).map((g) => `<tr><td><code>${g.id}</code></td><td>${g.players.map((p) => escape(p.name)).join(", ")}</td><td>${escape(g.status)}${g.completed ? " · completed" : " · unfinished"}<br/>${escape(g.phase)} · round ${g.round}</td><td>${g.settings.format === "async" ? "Asynchronous" : "Live"}<br/>${escape(g.settings.actionMode ?? "normal")}</td><td>${date(g.updatedAt)}</td><td>${escape(g.release ?? "Not started")}</td><td>${button("Inspect", "inspect", `data-id="${g.id}"`)}</td></tr>`).join("") || '<tr><td colspan="7">No matching online games.</td></tr>'}</tbody></table></div>`;
  }
  function subscribers() {
    return `<p>CSV export includes active, explicitly consented addresses only. Email ownership has not been verified. Withdrawn/deleted details are suppressed and never exported. CSV export includes all active addresses, fetched in bounded batches.</p><div class="table-scroll"><table><thead><tr><th>Email</th><th>Status</th><th>Consent</th><th>Source / wording</th><th>Actions</th></tr></thead><tbody>${(items as Row[]).map((row) => `<tr><td>${escape(row.email ?? "Email removed")}</td><td>${escape(row.status)}${row.withdrawn_at ? `<br/>${date(row.withdrawn_at)}` : ""}</td><td>${date(row.consent_at)}</td><td>${escape(row.consent_source)}<details><summary>${escape(row.consent_version)}</summary>${escape(row.consent_text)}</details></td><td>${row.status === "active" ? button("Withdraw", "withdraw", `data-id="${escape(row.id)}"`) : ""}${row.status !== "deleted" ? button("Delete email details", "delete-subscriber", `data-id="${escape(row.id)}"`) : ""}</td></tr>`).join("") || '<tr><td colspan="5">No matching subscribers.</td></tr>'}</tbody></table></div>`;
  }
  function feedback() {
    return `<p>This inbox contains feedback submitted on the site. The mailto Feedback button sends through the player's email app and is not automatically imported here. Resolved feedback is removed when this inbox is opened after its 12-month retention period.</p>${(items as Row[]).map((row) => `<article class="feedback-item"><header><strong>${escape(row.category)}</strong><span>${date(row.created_at)} · ${escape(row.release)}</span></header><p class="pre-line">${escape(row.message)}</p>${row.email ? `<p>Reply: <a href="mailto:${escape(encodeURIComponent(String(row.email)))}">${escape(row.email)}</a></p>` : ""}${row.game_ref ? `<p>Game reference: <code>${escape(row.game_ref)}</code>${/^[a-f0-9-]{36}$/.test(String(row.game_ref)) ? button("Inspect game", "inspect", `data-id="${escape(row.game_ref)}"`) : ""}</p>` : ""}<form class="feedback-edit" data-feedback-id="${escape(row.id)}"><label>Status<select name="status">${["new", "reviewing", "resolved"].map((value) => `<option ${row.status === value ? "selected" : ""}>${value}</option>`).join("")}</select></label><label>Private notes<textarea name="notes" maxlength="5000" rows="3">${escape(row.notes)}</textarea></label><div class="actions"><button type="submit">Save</button>${button("Delete feedback", "delete-feedback", `data-id="${escape(row.id)}"`)}</div></form></article>`).join("") || "<p>No matching feedback.</p>"}`;
  }
  function gameDetails(g: GameDetail) {
    const game = g.record.game;
    return `<section class="game-detail panel">${button("Close inspection", "close-detail")}<h2>Game ${g.id}</h2><p>${escape(g.scoreLabel)} · ${escape(g.endReason.replaceAll("_", " "))}</p><dl class="facts"><dt>Created</dt><dd>${date(g.createdAt)}</dd><dt>Started</dt><dd>${date(g.startedAt)}</dd><dt>Last activity</dt><dd>${date(g.updatedAt)}</dd><dt>Ended</dt><dd>${date(g.endedAt)}</dd><dt>Application</dt><dd>${escape(g.application?.version ?? "Not recorded")}</dd><dt>Git commit</dt><dd>${g.application?.commit ? `<a href="https://github.com/charlie-fish/space-force/commit/${escape(g.application.commit)}" target="_blank" rel="noopener noreferrer">${escape(g.application.commit)}</a>` : "Not recorded for this older game"}</dd></dl><div class="table-scroll"><table><thead><tr><th>Players</th><th>Planets Settled</th><th>Systems Patrolled</th><th>Techs Owned</th><th>Total Score</th><th>Credits</th></tr></thead><tbody>${g.scores.map((s) => `<tr><th>${escape(g.players.find((p) => p.id === s.player)?.name)}${g.winners.includes(s.player) ? " · winner" : ""}${g.players.find((p) => p.id === s.player)?.forfeited ? " · forfeited" : ""}</th><td>${s.planets}</td><td>${s.systems}</td><td>${s.techs}</td><td>${s.total}</td><td>${s.credits}</td></tr>`).join("")}</tbody></table></div><h3>Settings</h3><pre>${escape(JSON.stringify(g.settings, null, 2))}</pre>${game ? `<p>Engine ${escape(game.engine)} · content ${escape(game.content)} · schema ${game.schema} · seed ${game.seed} · ${game.initialEventCards} Events · ${game.roundLimit} rounds · revision ${game.revision}</p><p>Tech display: ${game.market.map((id) => escape(g.cards[id] ?? id)).join(", ")}</p><p>Active Event: ${game.activeEvent ? escape(g.cards[game.activeEvent.id]) : "None"}</p><h3>Board snapshot</h3><p>Stored system positions, orientations, ships, settlements, stacks and features. Unexplored contents remain labelled; this owner-only snapshot also retains the private record.</p><div class="board-snapshot">${g.board.map((s) => `<article><h4>${escape(s.name)} · (${s.q}, ${s.r})</h4>${s.image ? `<img loading="lazy" src="${escape(s.image.replace(/^\./, ""))}" width="160" height="180" alt="${escape(s.name)} artwork"/>` : ""}<p>${s.revealed ? "Face up" : "Unexplored"} · rotation ${s.rotation * 60}°</p><ul>${g.players.map((p) => `<li>${escape(p.name)}: ${s.ships[p.id]} Ships · ${s.planets.reduce((sum, planet) => sum + (planet.owners[p.id] ?? 0), 0)} Settlements</li>`).join("")}</ul><details><summary>Planets, stack and features</summary><pre>${escape(JSON.stringify({ planets: s.planets, stackBottomToTop: s.tokens.map((id) => g.players.find((p) => p.id === id)?.name), extraHoles: s.extraHoles, extraWarp: s.extraWarp, extraEdges: s.extraEdges }, null, 2))}</pre></details></article>`).join("")}</div>` : "<p>This room has not started a game.</p>"}${button("Download complete private game record (JSON)", "download-game")}<details><summary>Accepted actions and room history</summary><pre>${escape(JSON.stringify({ actions: game?.commands, history: game?.log, roomAudit: g.record.audit }, null, 2))}</pre></details></section>`;
  }
  function render() {
    if (destroyed) return;
    if (!signedIn) {
      login();
      return;
    }
    root.innerHTML = `<main class="admin-shell"><header class="admin-heading"><div><a class="wordmark" href="/">SPACE FORCE</a><h1>Private administration</h1></div>${method === "chatgpt" ? '<a href="/signout-with-chatgpt?returnTo=%2Fadmin%2F" target="_top">Sign out</a>' : button("Sign out", "logout")}</header><nav class="admin-tabs" aria-label="Administration">${(
      [
        ["games", "Games"],
        ["subscribers", "Subscribers"],
        ["feedback", "Feedback"],
        ["changelog", "Change log"],
        ["audit", "Admin audit"],
      ] as const
    )
      .map(
        ([id, label]) =>
          `<button type="button" data-admin-tab="${id}" aria-pressed="${tab === id}">${label}</button>`,
      )
      .join(
        "",
      )}</nav>${error ? `<p role="alert" class="error">${escape(error)}</p>` : ""}<section class="panel" aria-busy="${busy}"><div class="section-heading"><h2>${{ games: "Game records", subscribers: "Publication updates", feedback: "Feedback inbox", changelog: "Change log", audit: "Administration audit" }[tab]}</h2><div class="actions">${button("Refresh", "refresh")}${["games", "subscribers", "feedback"].includes(tab) ? button("Download CSV", "export") : ""}</div></div>${filtersMarkup()}${busy ? '<p role="status">Loading…</p>' : tab === "games" ? games() : tab === "subscribers" ? subscribers() : tab === "feedback" ? feedback() : tab === "changelog" ? `<p>Application ${escape(release?.version)} · deployed commit ${release?.commit ? `<a href="https://github.com/charlie-fish/space-force/commit/${escape(release.commit)}">${escape(release.commit)}</a>` : "unavailable"}</p><pre class="release-notes">${escape(release?.changelog)}</pre>` : `<div class="table-scroll"><table><thead><tr><th>When</th><th>Action</th><th>Actor</th><th>Target</th><th>Details</th></tr></thead><tbody>${(items as Row[]).map((row) => `<tr><td>${date(row.at)}</td><td>${escape(row.action)}</td><td><code>${escape(row.actor)}</code></td><td><code>${escape(row.target)}</code></td><td>${escape(row.details)}</td></tr>`).join("") || '<tr><td colspan="5">No administration actions recorded.</td></tr>'}</tbody></table></div>`}${tab !== "changelog" ? `<div class="pagination">${offset ? button("Previous page", "previous") : ""}<span>From record ${offset + 1}</span>${more ? button("Next page", "next") : ""}</div>` : ""}</section>${detail ? gameDetails(detail) : ""}<footer><a href="/">Return to game lobby</a> · <a href="/privacy/">Privacy notice</a></footer></main>`;
  }
  async function run(task: () => Promise<void>) {
    if (busy || destroyed) return;
    busy = true;
    error = "";
    render();
    try {
      await task();
    } catch (cause) {
      error = cause instanceof Error ? cause.message : "Please try again.";
    } finally {
      busy = false;
      render();
    }
  }
  async function load() {
    if (tab === "changelog") {
      release = await (await request("changelog")).json();
      more = false;
    } else {
      const result = await (await request(`${tab}?${query()}`)).json();
      items = result.items;
      more = result.more;
    }
  }
  async function saveBlob(blob: Blob, name: string) {
    const url = URL.createObjectURL(blob),
      anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = name;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const click = (event: Event) => {
    const el = (event.target as Element).closest<HTMLElement>(
      "[data-admin-action],[data-admin-tab]",
    );
    if (!el || busy) return;
    if (el.dataset.adminTab) {
      tab = el.dataset.adminTab as Tab;
      offset = 0;
      filters = {};
      detail = null;
      void run(load);
      return;
    }
    const action = el.dataset.adminAction,
      id = el.dataset.id;
    if (action === "close-detail") {
      detail = null;
      render();
      return;
    }
    if (action === "logout") {
      token = "";
      signedIn = false;
      items = [];
      detail = null;
      render();
      return;
    }
    if (action === "previous" || action === "next") {
      offset = Math.max(
        0,
        offset + (action === "next" ? 1 : -1) * (tab === "audit" ? 50 : 25),
      );
      void run(load);
    }
    if (action === "refresh") void run(load);
    if (action === "inspect")
      void run(async () => {
        detail = await (await request(`games/${id}`)).json();
      });
    if (action === "download-game" && detail)
      void run(async () => {
        const audited = await (
          await request(`games/${detail!.id}?download=1`)
        ).json();
        await saveBlob(
          new Blob([JSON.stringify(audited.record, null, 2)], {
            type: "application/json",
          }),
          `space-force-private-${detail!.id}.json`,
        );
      });
    if (action === "export")
      void run(async () => {
        const chunks: string[] = [];
        let next = "0";
        for (let page = 0; ; page++) {
          if (page >= 100)
            throw Error(
              "This export is too large. Narrow the filters and try again.",
            );
          const params = new URLSearchParams({ ...filters, offset: next });
          const response = await request(`${tab}.csv?${params}`),
            text = await response.text();
          chunks.push(
            page === 0
              ? text.replace(/^\uFEFF/, "")
              : text.slice(text.indexOf("\r\n") + 2),
          );
          next = response.headers.get("x-next-offset") ?? "";
          if (!next) break;
        }
        await saveBlob(
          new Blob(["\uFEFF", ...chunks], { type: "text/csv;charset=utf-8" }),
          `space-force-${tab}.csv`,
        );
      });
    if (
      ["withdraw", "delete-subscriber", "delete-feedback"].includes(
        action ?? "",
      )
    ) {
      if (
        !document.defaultView?.confirm(
          action === "withdraw"
            ? "Withdraw this address from publication updates?"
            : "Delete these personal details? This cannot be undone.",
        )
      )
        return;
      void run(async () => {
        await request(
          `${action === "delete-feedback" ? "feedback" : "subscribers"}/${id}`,
          { action: action === "withdraw" ? "withdraw" : "delete" },
        );
        await load();
      });
    }
  };
  const submit = (event: Event) => {
    const form = event.target as HTMLFormElement;
    if (!form.matches("#admin-filters,#admin-login,.feedback-edit")) return;
    event.preventDefault();
    if (busy) return;
    const value = (name: string) =>
      form.querySelector<HTMLInputElement>(`[name="${name}"]`)?.value ?? "";
    if (form.id === "admin-login") {
      token = value("token");
      void run(async () => {
        const session = await (await request("session")).json();
        signedIn = true;
        method = session.method;
        await load();
      });
    } else if (form.id === "admin-filters") {
      filters = Object.fromEntries(
        [...form.querySelectorAll<HTMLInputElement>("[name]")]
          .filter((field) => field.value)
          .map((field) => [field.name, field.value]),
      );
      offset = 0;
      void run(load);
    } else
      void run(async () => {
        await request(`feedback/${form.dataset.feedbackId}`, {
          status: value("status"),
          notes: value("notes"),
        });
        await load();
      });
  };
  root.addEventListener("click", click);
  root.addEventListener("submit", submit);
  const ready = run(async () => {
    const session = await (await request("session")).json();
    signedIn = true;
    method = session.method;
    await load();
  });
  return {
    ready,
    destroy() {
      destroyed = true;
      token = "";
      root.removeEventListener("click", click);
      root.removeEventListener("submit", submit);
      root.replaceChildren();
    },
  };
}
if (typeof document !== "undefined") {
  const root = document.getElementById("admin-app");
  if (root) mountAdministration(root);
}
