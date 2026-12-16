import { computerLabel } from "./computer-labels.js";
import { createQuickGame } from "./quick-play.js";
import { CommunityControls } from "./community-controls.js";
import { FEEDBACK_LINK } from "./community-content.js";
import { ART, HOME_SYSTEM_LABELS, TECH_PRESETS } from "./content.js";
import { escape } from "./html.js";
import { DisclosureState } from "./disclosure.js";
import { normalizeCode, isWordCode } from "./online/codes.js";
import { mountApp, rocket } from "./ui.js";
import { OnlineClient, RoomSession } from "./online/client.js";
import { PUBLIC_PRESETS } from "./online/protocol.js";
import type {
  OnlineSnapshot,
  RoomSettings,
  RoomSummary,
} from "./online/protocol.js";
import type { Game } from "./types.js";

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const defaults: RoomSettings = {
  capacity: 7,
  visibility: "private",
  format: "live",
  actionMode: "simultaneous",
  homeSystems: "normal",
  techPreset: "random",
  events: "full",
  responseHours: 24,
  graceHours: 24,
};
const editionLabel = (value: RoomSettings) => value.edition === "expansion" ? "Expansion (variable player powers)" : "Base game";
const control = (
  label: string,
  action: string,
  extra = "",
  disabled = false,
  style = "secondary",
) =>
  `<button type="button" class="${style}" data-lobby-action="${action}" ${extra} ${disabled ? "disabled" : ""}>${label}</button>`;
export function mountGameClient(
  root: HTMLElement,
  storage?: StorageLike,
  client = new OnlineClient(storage),
) {
  let active: RoomSession | null = null,
    gameApp: ReturnType<typeof mountApp> | null = null;
  let stopped = false,
    busy = false,
    error = "",
    available: boolean | null = null,
    name = "",
    roomCode = "",
    recovery = "";
  let screen: "home" | "waiting" | "game" | "local" = "home";
  let settings = { ...defaults },
    editSettings: RoomSettings | null = null,
    publicRooms: RoomSummary[] = [];
  let mode: "local" | "live" | "async" | null = null;
  let quickOpponents = 2;
  const disclosures = new DisclosureState(
    storage,
    "space-force.lobby.disclosures.v1",
  );
  let refreshTimer: ReturnType<typeof setTimeout> | null = null;
  let refreshing: Promise<void> | null = null;
  let checking: Promise<boolean> | null = null;
  const document = root.ownerDocument;
  const community = new CommunityControls(
    root,
    async (path, data) =>
      (await client.request(`/${path}`, "POST", data)).data as Record<
        string,
        unknown
      >,
  );
  const location = document.defaultView?.location;
  const invitation = new URLSearchParams(location?.hash.slice(1) ?? "");
  const invite = invitation.get("join");
  if (invite) {
    roomCode = invite;
    mode = invitation.get("mode") === "async" ? "async" : "live";
    settings.format = mode;
  }
  function invitationLink(room: RoomSummary) {
    return `${location?.origin ?? ""}${location?.pathname ?? "/"}#join=${encodeURIComponent(room.code)}&mode=${room.settings.format}`;
  }
  function scrollToSection(id: string) {
    const target = root.querySelector<HTMLElement>(`#${id}`),
      win = document.defaultView;
    if (!target) return;
    target.focus({ preventScroll: true });
    win?.scrollTo({
      top: target.getBoundingClientRect().top + (win.scrollY ?? 0),
      behavior: "auto",
    });
  }
  function settingsControls(value: RoomSettings) {
    const responseWindows = [12, 24, 48, 72];
    const currentResponse =
      screen === "waiting" && !responseWindows.includes(value.responseHours)
        ? `<option value="${value.responseHours}" selected disabled>${value.responseHours} hours (current)</option>`
        : "";
    return `<div class="lobby-settings"><label>Seats <select data-room-setting="capacity">${Array.from({ length: 6 }, (_, i) => `<option value="${i + 2}" ${value.capacity === i + 2 ? "selected" : ""}>${i + 2}</option>`).join("")}</select></label>${computerControls(value)}<label>Room <select data-room-setting="visibility"><option value="private" ${value.visibility === "private" ? "selected" : ""}>Private invitation</option><option value="public" ${value.visibility === "public" ? "selected" : ""}>Public waiting game</option></select></label>${screen === "waiting" ? `<label>Play <select data-room-setting="format"><option value="live" ${value.format === "live" ? "selected" : ""}>Live online</option><option value="async" ${value.format === "async" ? "selected" : ""}>Asynchronous Online</option></select></label>` : ""}<label>Action turns <select data-room-setting="actionMode"><option value="simultaneous" ${(value.actionMode ?? "normal") === "simultaneous" ? "selected" : ""}>Simultaneous actions</option><option value="normal" ${value.actionMode === "normal" || !value.actionMode ? "selected" : ""}>Normal turns</option></select></label><label>Home systems <select data-room-setting="homeSystems">${Object.entries(
      HOME_SYSTEM_LABELS,
    )
      .map(
        ([id, label]) =>
          `<option value="${id}" ${(value.homeSystems ?? "normal") === id ? "selected" : ""}>${label}</option>`,
      )
      .join(
        "",
      )}</select></label><label>Tech display <select data-room-setting="techPreset">${PUBLIC_PRESETS.map((id) => `<option value="${id}" ${value.techPreset === id ? "selected" : ""}>${TECH_PRESETS[id].label}</option>`).join("")}</select></label><label>Events <select data-room-setting="events"><option value="full" ${value.events === "full" ? "selected" : ""}>Random Events</option><option value="simpler" ${value.events === "simpler" ? "selected" : ""}>No Events (simple version)</option></select></label><label>Edition <select data-room-setting="edition"><option value="base" ${value.edition !== "expansion" ? "selected" : ""}>Base game</option><option value="expansion" ${value.edition === "expansion" ? "selected" : ""}>Expansion (variable player powers)</option></select></label>${value.format === "async" ? `<label>Response window <select data-room-setting="responseHours">${currentResponse}${responseWindows.map((n) => `<option value="${n}" ${value.responseHours === n ? "selected" : ""}>${n} hours</option>`).join("")}</select></label><label>Grace period <select data-room-setting="graceHours">${[12, 24, 48].map((n) => `<option value="${n}" ${value.graceHours === n ? "selected" : ""}>${n} hours</option>`).join("")}</select></label>` : ""}</div>`;
  }
  function actionRules(value: RoomSettings) {
    return value.actionMode === "simultaneous"
      ? "Choose token and slot secretly, then reveal and resolve actions. MOVE INTO, SETTLE and PRODUCE resolve in parallel first; ATTACK actions then resolve in parallel. Gravity Drive and Cyber Attack are excluded."
      : "Players resolve their actions one at a time in player order.";
  }
  function timing(value: RoomSettings) {
    return value.format === "async"
      ? `${value.responseHours} hours to respond, then ${value.graceHours} hours of grace before a removal vote.`
      : "Attend together. A required decision left unanswered, or a continuous disconnection, can qualify for removal after five minutes. A warning appears at four minutes.";
  }
  function roomList() {
    const relevant = publicRooms.filter(
      (room) => room.settings.format === mode,
    );
    return relevant.length
      ? relevant
          .map(
            (room) =>
              `<article class="public-room"><div><strong>${escape(room.members.find((m) => m.id === room.host)?.name ?? "Space Force")}'s game</strong><p>${room.settings.format === "async" ? "Asynchronous" : "Live"} · ${room.members.length} / ${room.settings.capacity} seats · ${room.settings.actionMode === "simultaneous" ? "Simultaneous actions" : "Normal turns"} · ${editionLabel(room.settings)} · ${HOME_SYSTEM_LABELS[room.settings.homeSystems ?? "normal"]} · ${TECH_PRESETS[room.settings.techPreset].label} · ${room.settings.events === "full" ? "Random Events" : "No Events"}</p></div>${control("Join", "join-public", `data-room="${room.code}"`, busy || room.members.length >= room.settings.capacity)}</article>`,
          )
          .join("")
      : "<p>No public games are waiting right now. Create one above or join a private invitation.</p>";
  }
  function savedList() {
    return (
      Object.values(client.seats)
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .map((record) => {
          const names = Array.isArray(record.turnNames)
            ? record.turnNames
                .filter((name) => typeof name === "string")
                .slice(0, 7)
            : [];
          const turn = names.length
            ? `${names.length > 1 ? "To act" : "Turn"}: ${names.map(escape).join(", ")}`
            : record.yourTurn && !record.paused
              ? "Your decision is due"
              : "Turn status unavailable";
          const progress =
            record.status === "finished"
              ? "Finished"
              : record.status === "waiting"
                ? "Waiting for players"
                : `${record.paused ? "Paused · " : ""}${turn}${record.yourTurn && names.length && !record.paused ? " · Your decision is due" : ""}`;
          return `<li><div><strong>${escape(record.name)}</strong><span>${record.format === "async" ? "Asynchronous" : "Live"} · ${progress}</span></div>${control(record.status === "finished" ? "View results" : "Resume", "resume", `data-room="${record.room}"`, busy)}</li>`;
        })
        .join("") ||
      "<li>Your online seats will appear here so you can return later.</li>"
    );
  }
  function savedGames() {
    return `<section class="console" aria-labelledby="saved-games-heading"><h2 id="saved-games-heading">Your live games</h2><ul class="saved-seats" id="saved-seats">${savedList()}</ul><p>Seats are saved in this browser. Your private three-word recovery key also works on another device.</p></section>`;
  }
  function computerControls(value: RoomSettings) {
    return `<label>Computer players <select data-room-setting="computers" aria-label="Computer players">${Array.from({ length: value.capacity }, (_, n) => `<option value="${n}" ${(value.computers ?? 0) === n ? "selected" : ""}>${n === 0 ? "None" : n}</option>`).join("")}</select></label>${Array.from({ length: value.computers ?? 0 }, (_, i) => `<label>Computer ${i + 1}<select data-room-computer="${i}" aria-label="Computer ${i + 1} difficulty"><option value="easier" ${(value.computerDifficulties?.[i] ?? "easier") === "easier" ? "selected" : ""}>${computerLabel("easier")}</option><option value="harder" ${value.computerDifficulties?.[i] === "harder" ? "selected" : ""}>${computerLabel("harder")}</option><option value="ultron" ${value.computerDifficulties?.[i] === "ultron" ? "selected" : ""}>${computerLabel("ultron")}</option></select></label>`).join("")}`;
  }
  function modeChoices() {
    return `<div class="play-modes" aria-label="Choose how to play">${(
      [
        ["local", "Pass-and-play", "Share one device with the whole table."],
        ["live", "Live Online", "Play together from separate devices."],
        [
          "async",
          "Asynchronous Online",
          "Take your turns over separate visits.",
        ],
      ] as const
    )
      .map(
        ([value, label, description]) =>
          `<button type="button" class="play-mode ${mode === value ? "selected" : ""}" data-lobby-action="mode" data-mode="${value}" aria-pressed="${mode === value}" ${busy ? "disabled" : ""}><strong>${label}</strong><span>${description}</span></button>`,
      )
      .join("")}</div>`;
  }
  function introduction() {
    return `<section class="game-introduction" aria-label="About Space Force"><p class="lead">Use fiendish cunning and powerful tech to grab as many planets as you can in this wild 2-7 player strategy game.</p><p><a href="https://www.youtube.com/watch?v=b5LjEQc_m4Y" target="_blank" rel="noopener noreferrer">Watch the rules video</a></p><p>For millennia, humankind’s expansion to the stars has been slow. But now, a breakthrough in hyperspace engine technology triggers a race to expand across the galaxy. Who will dominate?</p></section>${community.markup()}`;
  }
  function quickPlay() {
    return `<section class="quick-play" aria-label="Quick game"><button type="button" class="primary quick-play-button" data-lobby-action="quick-play" ${busy ? "disabled" : ""}>PLAY NOW against ${quickOpponents} computer opponent${quickOpponents === 1 ? "" : "s"}</button><label>Opponents<select data-quick-opponents aria-label="Computer opponents">${Array.from({ length: 6 }, (_, i) => `<option value="${i + 1}" ${quickOpponents === i + 1 ? "selected" : ""}>${i + 1}</option>`).join("")}</select></label></section>`;
  }
  function home() {
    if (stopped) return;
    const focused = document.activeElement as HTMLInputElement | null;
    const joinFocus =
      focused?.id === "private-room"
        ? { field: null, form: "join-room", start: null, end: null }
        : focused?.form && root.contains(focused) && focused.dataset.lobbyField
          ? {
              field: focused.dataset.lobbyField,
              form: focused.form.id,
              start: focused.selectionStart,
              end: focused.selectionEnd,
            }
          : null;
    disclosures.capture(root);
    screen = "home";
    const online = mode === "live" || mode === "async";
    root.innerHTML = `<main class="online-lobby"><header class="lobby-heading"><img src="${ART.cover.image}" width="155" height="212" alt="Space Force cover"/><div><span class="eyebrow">Space Force</span><h1>Choose how to play.</h1><p>World domination? Think bigger.</p></div></header>${introduction()}${quickPlay()}${modeChoices()}${online ? `<div class="public-games-shortcut">${control("Click for public games waiting for players", "to-public-games", 'aria-controls="public-games"')}</div>` : ""}${mode === null ? savedGames() : ""}${error ? `<p class="error" role="alert">${escape(error)}</p>` : ""}${
      online
        ? `
      ${available === false ? "<p class='scope-note'>The online service is unavailable at this address. You can still choose Pass-and-play.</p>" : ""}
      <div class="lobby-grid"><section class="console"><h2>Create a ${mode === "live" ? "Live Online" : "Asynchronous Online"} game</h2><form id="create-room"><label>Your name <input data-lobby-field="name" name="player-name" maxlength="24" autocomplete="nickname" required value="${escape(name)}"/></label>${settingsControls(settings)}<p class="timing-policy">${timing(settings)} Removal or a timer reset needs a strict majority of eligible other players. ${actionRules(settings)}</p><button class="primary" ${busy || !available ? "disabled" : ""}>${busy ? "Connecting…" : "Create room"}</button></form></section><section id="private-room" class="console" tabindex="-1" aria-labelledby="private-room-heading"><h2 id="private-room-heading">Join a private room</h2><form id="join-room"><label>Your name <input data-lobby-field="name" maxlength="24" required value="${escape(name)}" autocomplete="nickname"/></label><label>Three-word room code or invitation <input data-lobby-field="room" value="${escape(roomCode)}" required autocomplete="off" autocapitalize="none"/></label><button class="secondary" ${busy || !available ? "disabled" : ""}>Join room</button></form><details data-keep="recover"><summary>Resume with a private key</summary><form id="recover-seat"><label>Three-word private recovery key <input type="password" data-lobby-field="recovery" value="${escape(recovery)}" autocomplete="off" required/></label><button class="secondary" ${busy || !available ? "disabled" : ""}>Resume seat</button></form></details></section></div><section id="public-games" class="console" tabindex="-1" aria-labelledby="public-games-heading"><div class="section-heading"><h2 id="public-games-heading">Public games waiting for players</h2>${control("Refresh", "refresh", "", busy || !available, "quiet")}</div><div id="public-rooms">${roomList()}</div></section>${savedGames()}`
        : ""
    }<footer class="lobby-links"><a href="/privacy/" target="_blank" rel="noopener noreferrer">Privacy</a><a class="secondary feedback-mail" href="${FEEDBACK_LINK}">Feedback</a><a href="https://github.com/charlie-fish/space-force/releases/download/v4.3.0/space-force-v4.3.0-local.zip">Download offline ZIP</a><a href="/admin/">Administration</a></footer></main>`;
    disclosures.restore(root);
    if (joinFocus) {
      const target = joinFocus.field
        ? root.querySelector<HTMLInputElement>(
            `#${joinFocus.form} [data-lobby-field="${joinFocus.field}"]`,
          )
        : root.querySelector<HTMLElement>("#private-room");
      target?.focus({ preventScroll: true });
      if (joinFocus.field && joinFocus.start !== null && target)
        (target as HTMLInputElement).setSelectionRange(
          joinFocus.start,
          joinFocus.end,
        );
    }
  }
  function waiting() {
    if (!active || stopped) return;
    clearRefresh();
    disclosures.capture(root);
    screen = "waiting";
    const state = active.snapshot,
      room = state.room,
      you = room.members.find((m) => m.id === state.you)!,
      host = room.host === state.you;
    const open = [
      ...root.querySelectorAll<HTMLDetailsElement>("details[data-keep]"),
    ]
      .filter((d) => d.open)
      .map((d) => d.dataset.keep);
    root.innerHTML = `<main class="online-lobby waiting-room"><header class="lobby-heading"><div><span class="eyebrow">${room.settings.format === "async" ? "Asynchronous" : "Live online"} · ${room.settings.visibility === "private" ? "Private room" : "Public game"}</span><h1>Gather your fleet.</h1><p>${room.members.length} / ${room.settings.capacity} players</p></div>${control("Leave room", "leave", "", busy, "quiet")}</header>${error ? `<p class="error" role="alert">${escape(error)}</p>` : ""}<div class="lobby-grid"><section class="console"><h2>Players</h2><ol class="waiting-players">${room.members.map((member) => `<li>${rocket(member.style, 30)}<div><strong>${escape(member.name)}${member.id === state.you ? " (you)" : ""}${member.id === room.host ? " · host" : ""}${member.computer ? ` · ${computerLabel(member.computerDifficulty)}` : ""}</strong><span>${member.ready ? "Ready" : "Reviewing settings"} · ${member.computer ? "Server controlled" : member.connected ? "Connected" : "Away"}</span></div>${host && member.id !== state.you ? control("Remove", "remove-waiting", `data-member="${member.id}"`, busy, "quiet") : ""}</li>`).join("")}</ol>${control(you.ready ? "Not ready" : "I'm ready to play", "ready", "", busy, you.ready ? "secondary" : "primary")}${host ? control(`Start with ${room.members.length} players`, "start", "", busy || room.members.length < 2 || !room.members.every((m) => m.ready), "primary") : "<p>The host can start when everyone is ready.</p>"}</section><section class="console"><h2>Game settings</h2><p>${editionLabel(room.settings)} · ${HOME_SYSTEM_LABELS[room.settings.homeSystems ?? "normal"]} · ${TECH_PRESETS[room.settings.techPreset].label} Techs · ${room.settings.events === "full" ? "Random Events" : "No Events (simple version)"} · ${room.settings.actionMode === "simultaneous" ? "simultaneous actions" : "normal turns"}.</p><p>${actionRules(room.settings)}</p>${room.settings.homeSystems === "symmetrical" ? "<p>Mirror homes are assigned randomly when the game starts. Six-player games keep Asimov at the centre; seven-player games keep Adams as the seventh home.</p>" : ""}${room.members.length >= 4 ? "<p>Simultaneous actions are recommended for four or more players. The host can still choose normal turns.</p>" : ""}<p class="timing-policy">${timing(room.settings)} A strict majority of eligible other players must approve removal. A sole remaining player wins.</p><p>The starting player count determines the board and game length: 2–3 players use six rounds; 4–7 use five. Ragnarök can shorten play.</p>${host ? `<details data-keep="settings"><summary>Change settings</summary><form id="change-room">${settingsControls(editSettings ?? room.settings)}<p>Changing settings clears everyone's Ready status.</p><button class="secondary" ${busy ? "disabled" : ""}>Apply settings</button></form></details>` : ""}</section></div><section class="console"><h2>Invite players</h2><p>Share this invitation to join an empty seat before the game starts.</p><input readonly class="invitation" value="${escape(invitationLink(room))}" aria-label="Room invitation"/>${control("Copy invitation", "copy-invite", "", false, "secondary")}<p>Room code: <code>${room.code}</code></p><details data-keep="recovery"><summary>Private seat recovery</summary><p>Keep this key private. It can resume your seat on another device.</p><input readonly class="seat-key" value="${escape(active.recoveryKey)}" aria-label="Private recovery key"/>${control("Copy private key", "copy-key", "", false, "quiet")}</details></section></main>`;
    disclosures.restore(root);
    for (const key of open) {
      const d = root.querySelector<HTMLDetailsElement>(
        `details[data-keep="${key}"]`,
      );
      if (d) d.open = true;
    }
  }
  function showGame(snapshot: OnlineSnapshot) {
    if (!active || !snapshot.game || stopped) return;
    if (screen !== "game" || !gameApp) {
      gameApp?.destroy();
      root.innerHTML = '<div class="online-game-root"></div>';
      gameApp = mountApp(root.firstElementChild as HTMLElement, storage, {
        remote: active,
        onLobby: backHome,
      });
      screen = "game";
    }
    gameApp.receiveRemote(snapshot);
  }
  async function open(session: RoomSession) {
    clearRefresh();
    active?.stop();
    gameApp?.destroy();
    gameApp = null;
    active = session;
    editSettings = null;
    error = "";
    session.onUpdate = (snapshot) => {
      if (active !== session || stopped) return;
      snapshot.game ? showGame(snapshot) : waiting();
    };
    session.onClosed = (message) => {
      if (active !== session || stopped) return;
      backHome();
      error = message;
      home();
    };
    session.onConnection = (online, message) => {
      if (active !== session || stopped) return;
      const nextMessage = online ? "" : message,
        changed = nextMessage !== error;
      error = nextMessage;
      if (screen === "game") gameApp?.connection(error);
      else if (screen === "waiting" && changed) waiting();
    };
    if (session.snapshot.game) showGame(session.snapshot);
    else waiting();
    session.start(document);
  }
  function showLocal(initialGame?: Game) {
    clearRefresh();
    mode = "local";
    disclosures.capture(root);
    active?.stop();
    active = null;
    gameApp?.destroy();
    root.innerHTML = `<div class="online-lobby local-mode-heading" ${initialGame ? "hidden" : ""}>${introduction()}${quickPlay()}${modeChoices()}</div><div class="local-game-root"></div>`;
    screen = "local";
    gameApp = mountApp(
      root.querySelector<HTMLElement>(".local-game-root")!,
      storage,
      {
        onLobby: backHome,
        initialGame,
      },
    );
  }
  function backHome() {
    active?.stop();
    active = null;
    gameApp?.destroy();
    gameApp = null;
    error = "";
    mode = null;
    home();
    void refresh();
  }
  function clearRefresh() {
    if (refreshTimer) clearTimeout(refreshTimer);
    refreshTimer = null;
  }
  function canRefresh() {
    return (
      !stopped &&
      screen === "home" &&
      mode !== "local" &&
      (mode === "live" ||
        mode === "async" ||
        Object.values(client.seats).some(
          (record) => record.status !== "finished",
        )) &&
      document.visibilityState !== "hidden" &&
      document.defaultView?.navigator.onLine !== false
    );
  }
  function refresh(): Promise<void> {
    clearRefresh();
    if (!canRefresh()) return Promise.resolve();
    if (refreshing) return refreshing;
    const format = mode!;
    refreshing = (async () => {
      if (available === null) {
        checking ??=
          location?.protocol === "file:"
            ? Promise.resolve(false)
            : client.available();
        available = await checking;
        if (canRefresh()) home();
      }
      if (!available || !canRefresh() || mode !== format) return;
      const [directory, seats] = await Promise.allSettled([
        format === "live" || format === "async"
          ? client.rooms()
          : Promise.resolve(null),
        client.refreshSeats(),
      ]);
      if (
        !stopped &&
        screen === "home" &&
        mode === format &&
        document.visibilityState !== "hidden"
      ) {
        if (directory.status === "fulfilled") {
          if (directory.value) publicRooms = directory.value;
        } else
          error =
            directory.reason instanceof Error
              ? directory.reason.message
              : "Unable to refresh public games.";
        if (seats.status === "rejected")
          error =
            seats.reason instanceof Error
              ? seats.reason.message
              : "Unable to refresh saved games.";
        const list = root.querySelector("#public-rooms");
        if (list) list.innerHTML = roomList();
        const saved = root.querySelector("#saved-seats");
        if (saved) saved.innerHTML = savedList();
      }
    })()
      .catch((cause) => {
        error =
          cause instanceof Error ? cause.message : "Unable to refresh games.";
      })
      .finally(() => {
        refreshing = null;
        if (canRefresh() && available) {
          if (mode !== format) void refresh();
          else refreshTimer = setTimeout(() => void refresh(), 15_000);
        }
      });
    return refreshing;
  }
  const activityChanged = () => {
    clearRefresh();
    if (canRefresh()) void refresh();
  };
  async function run(task: () => Promise<unknown>) {
    if (busy || stopped) return;
    busy = true;
    error = "";
    screen === "waiting" ? waiting() : home();
    try {
      await task();
    } catch (cause) {
      error =
        cause instanceof Error
          ? cause.message
          : "The request could not be completed.";
    } finally {
      busy = false;
      if (screen === "home") home();
      else if (screen === "waiting") waiting();
    }
  }
  const input = (event: Event) => {
    const field = event.target as HTMLInputElement;
    if (field.dataset.lobbyField === "name") name = field.value;
    if (field.dataset.lobbyField === "room") roomCode = field.value;
    if (field.dataset.lobbyField === "recovery") recovery = field.value;
  };
  const change = (event: Event) => {
    const field = event.target as HTMLSelectElement,
      key = field.dataset.roomSetting as keyof RoomSettings | undefined;
    if (field.hasAttribute("data-quick-opponents")) {
      const opponents = Number(field.value);
      if (Number.isInteger(opponents) && opponents >= 1 && opponents <= 6) {
        quickOpponents = opponents;
        const button = root.querySelector(".quick-play-button");
        if (button)
          button.textContent = `PLAY NOW against ${opponents} computer opponent${opponents === 1 ? "" : "s"}`;
      }
      return;
    }
    if (field.dataset.roomComputer !== undefined) {
      const value =
        screen === "waiting"
          ? (editSettings ??= { ...active!.snapshot.room.settings })
          : settings;
      value.computerDifficulties = Array.from(
        { length: value.computers ?? 0 },
        (_, i) => value.computerDifficulties?.[i] ?? "easier",
      );
      const index = Number(field.dataset.roomComputer);
      if (
        index >= 0 &&
        index < value.computerDifficulties.length &&
        (field.value === "easier" ||
          field.value === "harder" ||
          field.value === "ultron")
      )
        value.computerDifficulties[index] = field.value;
      return;
    }
    if (!key) return;
    const value = [
      "capacity",
      "computers",
      "responseHours",
      "graceHours",
    ].includes(key)
      ? Number(field.value)
      : field.value;
    if (screen === "waiting")
      editSettings = {
        ...(editSettings ?? active!.snapshot.room.settings),
        [key]: value,
      };
    else settings = { ...settings, [key]: value };
    if (key === "capacity") {
      if (screen === "waiting")
        editSettings!.computers = Math.min(
          editSettings!.computers ?? 0,
          Number(value) - 1,
        );
      else
        settings.computers = Math.min(
          settings.computers ?? 0,
          Number(value) - 1,
        );
    }
    if (key === "capacity" || key === "computers") {
      const current = screen === "waiting" ? editSettings! : settings;
      current.computerDifficulties = Array.from(
        { length: current.computers ?? 0 },
        (_, i) => current.computerDifficulties?.[i] ?? "harder",
      );
    }
    if (key === "format" || key === "capacity" || key === "computers")
      screen === "waiting" ? waiting() : home();
  };
  const submit = (event: Event) => {
    const form = event.target as HTMLFormElement;
    if (form.id === "setup-form") {
      const heading = root.querySelector<HTMLElement>(".local-mode-heading");
      if (heading) heading.hidden = true;
      return;
    }
    if (
      !["create-room", "join-room", "recover-seat", "change-room"].includes(
        form.id,
      )
    )
      return;
    event.preventDefault();
    name =
      form.querySelector<HTMLInputElement>('[data-lobby-field="name"]')
        ?.value ?? name;
    if (form.id === "create-room")
      void run(async () => open(await client.create(name, settings)));
    else if (form.id === "join-room") {
      let code = roomCode.trim();
      if (code.includes("#join="))
        code = decodeURIComponent(code.split("#join=")[1].split(/[?&#]/)[0]);
      code = normalizeCode(code);
      if (!isWordCode(code) && !/^[a-f0-9-]{36}$/.test(code)) {
        error = "Enter the three-word room code or complete invitation.";
        home();
        return;
      }
      void run(async () => open(await client.join(code, name)));
    } else if (form.id === "recover-seat")
      void run(async () => open(await client.recover(recovery)));
    else if (active)
      void run(async () => {
        await active!.action("settings", {
          settings: editSettings ?? active!.snapshot.room.settings,
        });
        editSettings = null;
      });
  };
  const click = (event: Event) => {
    const heading = root.querySelector<HTMLElement>(".local-mode-heading");
    if (heading && screen === "local")
      heading.hidden = Boolean(gameApp?.getGame());
    const button = (event.target as Element).closest<HTMLButtonElement>(
      "[data-lobby-action]",
    );
    if (!button || button.disabled) return;
    const action = button.dataset.lobbyAction;
    if (action === "quick-play") {
      showLocal(createQuickGame(quickOpponents));
      return;
    }
    if (action === "to-public-games") {
      scrollToSection("public-games");
      return;
    }
    if (action === "mode") {
      const selected = button.dataset.mode;
      if (selected !== "local" && selected !== "live" && selected !== "async")
        return;
      if (screen === "local") {
        gameApp?.destroy();
        gameApp = null;
      }
      mode = selected;
      if (selected === "local") showLocal();
      else {
        settings = { ...settings, format: selected };
        error = "";
        home();
        void refresh();
      }
      return;
    }
    if (action === "local") {
      showLocal();
      return;
    }
    if (action === "refresh") {
      void refresh();
      return;
    }
    if (action === "resume") {
      void run(async () => open(await client.resume(button.dataset.room!)));
      return;
    }
    if (action === "join-public") {
      if (!name.trim()) {
        roomCode = button.dataset.room!;
        error = "Enter your name to join this game.";
        home();
        root
          .querySelector<HTMLInputElement>('[data-lobby-field="name"]')
          ?.focus();
        return;
      }
      void run(async () => open(await client.join(button.dataset.room!, name)));
      return;
    }
    if (!active) return;
    if (action === "ready")
      void run(() =>
        active!.action("ready", {
          ready: !active!.snapshot.room.members.find(
            (m) => m.id === active!.snapshot.you,
          )!.ready,
          settings: active!.snapshot.room.settings,
        }),
      );
    if (action === "start")
      void run(() =>
        active!.action("start", { version: active!.snapshot.room.version }),
      );
    if (action === "remove-waiting")
      void run(() =>
        active!.action("remove-waiting", { member: button.dataset.member }),
      );
    if (action === "leave")
      void run(async () => {
        await active!.leave();
        backHome();
      });
    if (action === "copy-invite" || action === "copy-key") {
      const value =
        action === "copy-key"
          ? active.recoveryKey
          : invitationLink(active.snapshot.room);
      root
        .querySelector<HTMLInputElement>(
          action === "copy-key" ? ".seat-key" : ".invitation",
        )
        ?.select();
      void document.defaultView?.navigator.clipboard
        ?.writeText(value)
        .catch(() => {});
    }
  };
  document.addEventListener("visibilitychange", activityChanged);
  document.defaultView?.addEventListener("online", activityChanged);
  document.defaultView?.addEventListener("offline", activityChanged);
  root.addEventListener("click", click);
  root.addEventListener("submit", submit);
  root.addEventListener("input", input);
  root.addEventListener("change", change);
  root.addEventListener("toggle", disclosures.toggle, true);
  home();
  if (invite) scrollToSection("private-room");
  const ready = refresh();
  return {
    ready,
    client,
    open,
    showLocal,
    getSession: () => active,
    getGameApp: () => gameApp,
    destroy: () => {
      community.destroy();
      stopped = true;
      active?.stop();
      gameApp?.destroy();
      clearRefresh();
      document.removeEventListener("visibilitychange", activityChanged);
      document.defaultView?.removeEventListener("online", activityChanged);
      document.defaultView?.removeEventListener("offline", activityChanged);
      root.removeEventListener("click", click);
      root.removeEventListener("submit", submit);
      root.removeEventListener("input", input);
      root.removeEventListener("change", change);
      root.removeEventListener("toggle", disclosures.toggle, true);
      root.replaceChildren();
    },
  };
}
