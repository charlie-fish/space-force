import { escape } from "./html.js";
import {
  CONSENT_TEXT,
  CONSENT_VERSION,
  CONTACT,
  FEEDBACK_LINK,
} from "./community-content.js";

type Requester = (
  path: string,
  data: unknown,
) => Promise<Record<string, unknown>>;
let nextScope = 0;
export async function communityRequest(path: string, data: unknown) {
  const response = await fetch(`/api/${path}`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  const reply = await response.json();
  if (!response.ok) throw Error(reply.error ?? "Please try again later.");
  return reply as Record<string, unknown>;
}

/** No requests until a person submits. Contact drafts live only in memory. */
export class CommunityControls {
  private scope = String(++nextScope);
  private drafts = {
    email: "",
    consent: false,
    message: "",
    reply: "",
    category: "other",
    website: "",
  };
  private open = { newsletter: false, feedback: false };
  private status = { newsletter: "", feedback: "" };
  private busy = new Set<string>();
  private withdrawal = "";
  private gameRef: string | null = null;
  private source = "lobby";
  private destroyed = false;
  constructor(
    private root: HTMLElement,
    private request: Requester = communityRequest,
  ) {
    root.addEventListener("input", this.input);
    root.addEventListener("change", this.input);
    root.addEventListener("toggle", this.toggle, true);
    root.addEventListener("submit", this.submit);
  }
  private get hosted() {
    return this.root.ownerDocument.defaultView?.location.protocol !== "file:";
  }
  private url(path: string) {
    return this.hosted ? path : `https://www.spaceforce.digital${path}`;
  }
  markup(source = "lobby", gameRef: string | null = null): string {
    this.source = source;
    this.gameRef = gameRef;
    const notice = `<a href="${this.url("/privacy/")}" target="_blank" rel="noopener noreferrer">Privacy notice</a>`;
    const trap =
      '<label class="community-honeypot" aria-hidden="true">Website<input name="website" data-community-field="website" tabindex="-1" autocomplete="off"/></label>';
    const news = `<details data-community-details="newsletter" ${this.open.newsletter ? "open" : ""}><summary>Subscribe for updates about the Space Force board game</summary><div data-community-panel="newsletter"><form data-community-form="newsletter"><label>Email address<input type="email" name="email" data-community-field="email" maxlength="254" autocomplete="email" required value="${escape(this.drafts.email)}"/></label><label class="check-row"><input type="checkbox" data-community-field="consent" ${this.drafts.consent ? "checked" : ""} required/>${CONSENT_TEXT}</label>${trap}<p class="community-small">${notice} · Charlie Fish · <a href="mailto:${CONTACT}">${CONTACT}</a></p><button type="submit" class="secondary" ${!this.hosted || this.busy.has("newsletter") ? "disabled" : ""}>${this.busy.has("newsletter") ? "Saving…" : "Subscribe"}</button>${!this.hosted ? `<p>Subscribe on <a href="https://www.spaceforce.digital">the online website</a>.</p>` : ""}</form><div role="status" class="community-result">${this.result("newsletter")}</div></div></details>`;
    const feedback = `<a class="secondary feedback-mail" href="${FEEDBACK_LINK}">Feedback</a><details data-community-details="feedback" ${this.open.feedback ? "open" : ""}><summary>Send feedback directly on this site</summary><div data-community-panel="feedback"><form data-community-form="feedback"><label>Category<select data-community-field="category"><option value="other">Other</option><option value="bug" ${this.drafts.category === "bug" ? "selected" : ""}>Bug</option><option value="rules" ${this.drafts.category === "rules" ? "selected" : ""}>Rules</option><option value="suggestion" ${this.drafts.category === "suggestion" ? "selected" : ""}>Suggestion</option></select></label><label>Your feedback<textarea data-community-field="message" minlength="5" maxlength="5000" rows="4" required>${escape(this.drafts.message)}</textarea></label><label>Reply email (optional)<input type="email" data-community-field="reply" maxlength="254" autocomplete="email" value="${escape(this.drafts.reply)}"/></label>${trap}<p class="community-small">${notice}. This message is stored privately for Charlie to review. It does not subscribe you to updates.</p><button type="submit" class="secondary" ${!this.hosted || this.busy.has("feedback") ? "disabled" : ""}>${this.busy.has("feedback") ? "Sending…" : "Send feedback"}</button></form><div role="status" class="community-result">${this.result("feedback")}</div></div></details>`;
    return `<section class="community-controls" data-community-scope="${this.scope}" aria-label="Feedback and updates">${source === "lobby" ? news + feedback : feedback + news}</section>`;
  }
  private owns(event: Event) {
    return (
      (event.target as Element)
        .closest("[data-community-scope]")
        ?.getAttribute("data-community-scope") === this.scope
    );
  }
  private result(kind: "newsletter" | "feedback") {
    return `${escape(this.status[kind])}${kind === "newsletter" && this.withdrawal ? `<p><a class="withdrawal-link" href="${escape(this.withdrawal)}">New subscription withdrawal link</a>. For an existing subscription, use your original link or email <a href="mailto:${CONTACT}">Charlie</a> to withdraw.</p>` : ""}`;
  }
  private input = (event: Event) => {
    if (!this.owns(event)) return;
    const field = event.target as HTMLInputElement;
    const key = field.dataset.communityField as
      | keyof typeof this.drafts
      | undefined;
    if (key === "consent") this.drafts.consent = field.checked;
    else if (key && key in this.drafts) this.drafts[key] = field.value;
  };
  private toggle = (event: Event) => {
    if (!this.owns(event)) return;
    const field = event.target as HTMLDetailsElement,
      key = field.dataset.communityDetails;
    if (key === "newsletter" || key === "feedback") this.open[key] = field.open;
  };
  private submit = (event: Event) => {
    if (!this.owns(event)) return;
    const form = event.target as HTMLFormElement,
      kind = form.dataset.communityForm;
    if (kind !== "newsletter" && kind !== "feedback") return;
    event.preventDefault();
    if (!this.hosted || this.busy.has(kind) || !form.checkValidity()) return;
    this.busy.add(kind);
    const control = form.querySelector<HTMLButtonElement>(
      'button[type="submit"]',
    );
    if (control) control.disabled = true;
    this.status[kind] = "";
    const read = (key: string) =>
      form.querySelector<HTMLInputElement>(`[data-community-field="${key}"]`)
        ?.value ?? "";
    const body =
      kind === "newsletter"
        ? {
            email: read("email"),
            consent: form.querySelector<HTMLInputElement>(
              '[data-community-field="consent"]',
            )!.checked,
            consentVersion: CONSENT_VERSION,
            source: this.source,
            website: read("website"),
          }
        : {
            message: read("message"),
            email: read("reply"),
            category: read("category"),
            gameRef: this.gameRef,
            website: read("website"),
          };
    void this.request(
      kind === "newsletter" ? "subscriptions" : "feedback",
      body,
    )
      .then((reply) => {
        if (kind === "newsletter") {
          this.status.newsletter =
            "Thank you. Your subscription request has been recorded. If you previously withdrew this address, contact Charlie to subscribe again.";
          const origin =
            this.root.ownerDocument.defaultView?.location.origin ?? "";
          this.withdrawal = `${origin}/unsubscribe/#key=${encodeURIComponent(String(reply.withdrawalKey))}`;
          this.drafts.email = "";
          this.drafts.consent = false;
        } else {
          this.status.feedback =
            "Thank you. Your feedback has been sent to Charlie's private inbox.";
          this.drafts.message = "";
          this.drafts.reply = "";
        }
      })
      .catch((error) => {
        this.status[kind] =
          error instanceof Error ? error.message : "Please try again later.";
      })
      .finally(() => {
        this.busy.delete(kind);
        if (this.destroyed) return;
        const panel = this.root.querySelector(
          `[data-community-panel="${kind}"]`,
        );
        if (!panel) return;
        const result = panel.querySelector(".community-result");
        if (result) result.innerHTML = this.result(kind);
        const button = panel.querySelector<HTMLButtonElement>(
          'button[type="submit"]',
        );
        if (button) button.disabled = false;
      });
  };
  destroy() {
    this.destroyed = true;
    this.root.removeEventListener("input", this.input);
    this.root.removeEventListener("change", this.input);
    this.root.removeEventListener("toggle", this.toggle, true);
    this.root.removeEventListener("submit", this.submit);
  }
}
