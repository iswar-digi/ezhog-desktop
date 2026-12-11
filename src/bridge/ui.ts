import { isMacOS, LEGAL_URLS } from "../shared/env";
import { buildFormResponsesPath } from "../shared/routing";
import type {
  DesktopFormSummary,
  DesktopPreferences,
  DesktopRuntimeInfo,
  UpdateAvailability,
} from "../shared/types";

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface PaletteHandlers {
  searchForms: (query: string) => Promise<DesktopFormSummary[]>;
  onNavigate: (path: string) => void;
  onCopyShareLink: (form?: DesktopFormSummary) => void;
  onExportForm: (form?: DesktopFormSummary) => void;
  onOpenSettings: () => void;
  onCheckUpdates: () => void;
}

export interface SettingsModalHandlers {
  getPreferences: () => DesktopPreferences;
  getRuntimeInfo: () => DesktopRuntimeInfo | null;
  onUpdatePreferences: (patch: Partial<DesktopPreferences>) => Promise<void>;
  onNavigate: (path: string) => void;
  onOpenExternal: (url: string) => void;
  onCheckUpdates: () => void;
}

const HOST_ID = "ezhog-desktop-overlay-host";

const OVERLAY_STYLES = `
  :host {
    all: initial;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
  }
  * { box-sizing: border-box; }
  .ezd-banner-stack {
    position: fixed;
    top: 12px;
    right: 16px;
    z-index: 2147483640;
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: min(440px, calc(100vw - 32px));
    pointer-events: none;
  }
  .ezd-banner {
    pointer-events: auto;
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 8px;
    padding: 14px 16px;
    border-radius: 14px;
    background: #1b1e2b;
    color: #f8fafc;
    border: 1px solid rgba(255, 127, 35, 0.45);
    box-shadow: 0 14px 36px rgba(0, 0, 0, 0.28);
    font-size: 13px;
    line-height: 1.4;
  }
  .ezd-banner-head {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .ezd-banner-dot {
    width: 9px;
    height: 9px;
    border-radius: 999px;
    background: #ff7f23;
    flex-shrink: 0;
  }
  .ezd-banner-title {
    font-weight: 600;
    font-size: 13.5px;
    color: #ffffff;
    line-height: 1.3;
  }
  .ezd-banner-sub {
    margin: 0;
    color: #cbd5e1;
    font-size: 12.5px;
    line-height: 1.45;
  }
  .ezd-btn-row {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 2px;
  }
  .ezd-btn {
    appearance: none;
    border: 0;
    border-radius: 9px;
    padding: 6px 11px;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    background: #ff7f23;
    color: #fff;
  }
  .ezd-btn:hover { background: #e66a10; }
  .ezd-btn.secondary {
    background: rgba(255, 255, 255, 0.12);
    color: #f1f5f9;
  }
  .ezd-btn.secondary:hover {
    background: rgba(255, 255, 255, 0.2);
  }
  .ezd-toast-stack {
    position: fixed;
    bottom: 18px;
    right: 18px;
    z-index: 2147483641;
    display: flex;
    flex-direction: column;
    gap: 8px;
    max-width: 380px;
    pointer-events: none;
  }
  .ezd-toast {
    pointer-events: auto;
    background: #181a24;
    color: #f8fafc;
    border: 1px solid #2e3244;
    border-radius: 14px;
    padding: 12px 14px;
    box-shadow: 0 14px 32px rgba(0, 0, 0, 0.3);
    font-size: 13px;
  }
  .ezd-toast-title {
    font-weight: 600;
    margin-bottom: 3px;
  }
  .ezd-toast-body {
    color: #cbd5e1;
    font-size: 12px;
    line-height: 1.4;
  }
  .ezd-toast-actions {
    margin-top: 9px;
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
  }
  .ezd-backdrop {
    position: fixed;
    inset: 0;
    z-index: 2147483645;
    background: rgba(10, 12, 20, 0.58);
    backdrop-filter: blur(4px);
    display: flex;
    align-items: flex-start;
    justify-content: center;
    padding-top: 10vh;
  }
  .ezd-modal {
    width: min(600px, calc(100vw - 32px));
    max-height: 76vh;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    border-radius: 18px;
    background: #ffffff;
    color: #181a26;
    border: 1px solid #e5e7eb;
    box-shadow: 0 24px 64px rgba(0, 0, 0, 0.32);
  }
  @media (prefers-color-scheme: dark) {
    .ezd-modal {
      background: #171923;
      color: #f4f5f8;
      border-color: #2b2f40;
    }
  }
  .ezd-palette-input {
    width: 100%;
    border: 0;
    border-bottom: 1px solid rgba(148, 163, 184, 0.25);
    padding: 16px 18px;
    font-size: 15px;
    outline: none;
    background: transparent;
    color: inherit;
  }
  .ezd-list {
    overflow-y: auto;
    padding: 8px;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .ezd-section-label {
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: #64748b;
    padding: 8px 10px 4px;
  }
  .ezd-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 10px 12px;
    border-radius: 10px;
    cursor: pointer;
    border: 0;
    background: transparent;
    color: inherit;
    text-align: left;
    width: 100%;
    font-size: 13px;
  }
  .ezd-item:hover, .ezd-item:focus {
    background: rgba(255, 127, 35, 0.12);
    outline: none;
  }
  .ezd-item-title { font-weight: 600; }
  .ezd-item-meta { font-size: 11px; color: #64748b; }
  .ezd-kbd {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 11px;
    padding: 2px 6px;
    border-radius: 6px;
    border: 1px solid rgba(148, 163, 184, 0.35);
    color: #64748b;
  }
  .ezd-settings-head {
    padding: 18px 20px 14px;
    border-bottom: 1px solid rgba(148, 163, 184, 0.22);
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .ezd-settings-head h2 {
    margin: 0;
    font-size: 16px;
    font-weight: 700;
  }
  .ezd-settings-body {
    padding: 16px 20px 20px;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .ezd-toggle-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    padding: 12px 14px;
    border-radius: 12px;
    border: 1px solid rgba(148, 163, 184, 0.24);
  }
  .ezd-toggle-row strong {
    display: block;
    font-size: 13px;
    margin-bottom: 2px;
  }
  .ezd-toggle-row span {
    display: block;
    font-size: 12px;
    color: #64748b;
  }
  .ezd-toggle-row input[type="checkbox"] {
    width: 18px;
    height: 18px;
    accent-color: #ff7f23;
    cursor: pointer;
    flex-shrink: 0;
  }
  .ezd-links-row {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    padding-top: 6px;
    border-top: 1px solid rgba(148, 163, 184, 0.2);
  }
  .ezd-link-btn {
    border: 1px solid rgba(148, 163, 184, 0.3);
    background: transparent;
    color: inherit;
    border-radius: 9px;
    padding: 7px 11px;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
  }
  .ezd-link-btn:hover {
    border-color: #ff7f23;
    color: #ff7f23;
  }
  .ezd-meta-foot {
    font-size: 11px;
    color: #64748b;
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .ezd-backdrop.centered {
    align-items: center;
    padding: 20px;
    background: rgba(31, 34, 51, 0.45);
  }
  .ezd-limit-modal {
    width: min(430px, calc(100vw - 32px));
    max-height: none;
    background: #ffffff !important;
    color: #1f2233 !important;
    border: 1px solid #f0dfd1 !important;
    border-radius: 26px;
    padding: 28px 28px 24px;
    box-shadow: 0 20px 55px rgba(37, 37, 56, 0.16);
    text-align: center;
    align-items: center;
  }
  .ezd-limit-pill {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    font-size: 12.5px;
    font-weight: 700;
    color: #ff7f23;
    background: #fff4eb;
    padding: 5px 13px;
    border-radius: 999px;
    margin-bottom: 14px;
  }
  .ezd-limit-art {
    width: 72px;
    height: 72px;
    border-radius: 999px;
    background: #fff7f0;
    border: 1px solid #fde2cc;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    margin: 2px auto 14px;
  }
  .ezd-limit-title {
    margin: 0;
    font-size: 20px;
    font-weight: 700;
    line-height: 1.3;
    color: #1f2233;
  }
  .ezd-limit-desc {
    margin: 8px auto 22px;
    max-width: 320px;
    font-size: 13.5px;
    line-height: 1.5;
    color: #64697d;
  }
  .ezd-limit-actions {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .ezd-limit-upgrade {
    width: 100%;
    height: 46px;
    border: 0;
    border-radius: 999px;
    background: #ff7f23;
    color: #ffffff;
    font-size: 14.5px;
    font-weight: 700;
    cursor: pointer;
    box-shadow: 0 8px 20px rgba(255, 127, 35, 0.28);
    transition: background 0.15s ease, transform 0.12s ease;
  }
  .ezd-limit-upgrade:hover {
    background: #e86b11;
  }
  .ezd-limit-upgrade:active {
    transform: scale(0.99);
  }
  .ezd-limit-cancel {
    width: 100%;
    height: 42px;
    border-radius: 999px;
    border: 1.5px solid #f2cbb0;
    background: #ffffff;
    color: #ff7f23;
    font-size: 13.5px;
    font-weight: 600;
    cursor: pointer;
    transition: background 0.15s ease, border-color 0.15s ease;
  }
  .ezd-limit-cancel:hover {
    background: #fff9f5;
    border-color: #ff7f23;
  }
`;

export class DesktopOverlayUI {
  private shadow: ShadowRoot | null = null;
  private bannerStack: HTMLDivElement | null = null;
  private toastStack: HTMLDivElement | null = null;
  private activeModal: HTMLDivElement | null = null;
  private banners = new Map<string, HTMLDivElement>();

  private ensureRoot(): ShadowRoot {
    if (this.shadow && document.getElementById(HOST_ID)) {
      return this.shadow;
    }

    let host = document.getElementById(HOST_ID);
    if (!host) {
      host = document.createElement("div");
      host.id = HOST_ID;
      (document.body || document.documentElement).appendChild(host);
    }

    const shadow = host.shadowRoot || host.attachShadow({ mode: "open" });
    shadow.innerHTML = "";

    const style = document.createElement("style");
    style.textContent = OVERLAY_STYLES;
    shadow.appendChild(style);

    const bannerStack = document.createElement("div");
    bannerStack.className = "ezd-banner-stack";
    shadow.appendChild(bannerStack);

    const toastStack = document.createElement("div");
    toastStack.className = "ezd-toast-stack";
    shadow.appendChild(toastStack);

    this.shadow = shadow;
    this.bannerStack = bannerStack;
    this.toastStack = toastStack;
    return shadow;
  }

  public showToast(
    title: string,
    body?: string,
    actions: ToastAction[] = [],
    durationMs = 6000,
  ): void {
    this.ensureRoot();
    if (!this.toastStack) return;

    const toast = document.createElement("div");
    toast.className = "ezd-toast";

    const titleEl = document.createElement("div");
    titleEl.className = "ezd-toast-title";
    titleEl.textContent = title;
    toast.appendChild(titleEl);

    if (body) {
      const bodyEl = document.createElement("div");
      bodyEl.className = "ezd-toast-body";
      bodyEl.textContent = body;
      toast.appendChild(bodyEl);
    }

    if (actions.length > 0) {
      const actionsRow = document.createElement("div");
      actionsRow.className = "ezd-toast-actions";
      actions.forEach((act, idx) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = idx === 0 ? "ezd-btn" : "ezd-btn secondary";
        btn.textContent = act.label;
        btn.addEventListener("click", () => {
          act.onClick();
          toast.remove();
        });
        actionsRow.appendChild(btn);
      });
      toast.appendChild(actionsRow);
    }

    this.toastStack.appendChild(toast);
    if (durationMs > 0) {
      window.setTimeout(() => toast.remove(), durationMs);
    }
  }

  public showBanner(
    id: string,
    title: string,
    subtitle: string,
    actions: ToastAction[] = [],
  ): void {
    this.ensureRoot();
    if (!this.bannerStack) return;

    this.dismissBanner(id);

    const banner = document.createElement("div");
    banner.className = "ezd-banner";

    const headRow = document.createElement("div");
    headRow.className = "ezd-banner-head";
    const dot = document.createElement("span");
    dot.className = "ezd-banner-dot";
    const t = document.createElement("span");
    t.className = "ezd-banner-title";
    t.textContent = title;
    headRow.appendChild(dot);
    headRow.appendChild(t);
    banner.appendChild(headRow);

    const s = document.createElement("p");
    s.className = "ezd-banner-sub";
    s.textContent = subtitle;
    banner.appendChild(s);

    if (actions.length > 0) {
      const btnRow = document.createElement("div");
      btnRow.className = "ezd-btn-row";
      actions.forEach((act, idx) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = idx === 0 ? "ezd-btn" : "ezd-btn secondary";
        btn.textContent = act.label;
        btn.addEventListener("click", act.onClick);
        btnRow.appendChild(btn);
      });
      banner.appendChild(btnRow);
    }

    this.bannerStack.appendChild(banner);
    this.banners.set(id, banner);
  }

  public dismissBanner(id: string): void {
    const existing = this.banners.get(id);
    if (existing) {
      existing.remove();
      this.banners.delete(id);
    }
  }

  public showUpdateBanner(
    update: UpdateAvailability,
    onInstall: () => Promise<void>,
  ): void {
    let installing = false;
    this.showBanner(
      "updater",
      `EzHog v${update.version} is ready`,
      "Restart to apply the latest performance and security improvements.",
      [
        {
          label: "Restart to Update",
          onClick: () => {
            if (installing) return;
            installing = true;
            this.showBanner(
              "updater",
              `Installing EzHog v${update.version}…`,
              "Downloading verified package and restarting shortly.",
              [],
            );
            void onInstall().catch(() => {
              installing = false;
              this.dismissBanner("updater");
              this.showToast("Update failed", "Please try again from the tray menu.");
            });
          },
        },
        {
          label: "Later",
          onClick: () => this.dismissBanner("updater"),
        },
      ],
    );
  }

  public closeModal(): void {
    if (this.activeModal) {
      this.activeModal.remove();
      this.activeModal = null;
    }
  }

  public openCommandPalette(handlers: PaletteHandlers): void {
    const shadow = this.ensureRoot();
    this.closeModal();

    const mod = isMacOS() ? "⌘" : "Ctrl";
    const backdrop = document.createElement("div");
    backdrop.className = "ezd-backdrop";
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) this.closeModal();
    });

    const modal = document.createElement("div");
    modal.className = "ezd-modal";

    const input = document.createElement("input");
    input.type = "text";
    input.className = "ezd-palette-input";
    input.placeholder = "Search forms, responses, or run a desktop command…";
    modal.appendChild(input);

    const list = document.createElement("div");
    list.className = "ezd-list";
    modal.appendChild(list);

    backdrop.appendChild(modal);
    shadow.appendChild(backdrop);
    this.activeModal = backdrop;

    const quickCommands = [
      {
        title: "+ Create New Form / Quiz",
        meta: "Open AI Form Builder",
        kbd: `${mod}+N`,
        run: () => handlers.onNavigate("/create"),
      },
      {
        title: "Open Workspace Dashboard",
        meta: "All forms & quizzes",
        kbd: "",
        run: () => handlers.onNavigate("/workspace"),
      },
      {
        title: "Copy Active / Latest Form Share Link",
        meta: "Copy public form URL to clipboard",
        kbd: `${mod}+⇧+C`,
        run: () => handlers.onCopyShareLink(),
      },
      {
        title: "Export Form Responses (CSV / JSON)",
        meta: "Save natively to your computer",
        kbd: `${mod}+⇧+E`,
        run: () => handlers.onExportForm(),
      },
      {
        title: "Desktop & Account Settings",
        meta: "Notifications, System Tray & Billing",
        kbd: `${mod}+,`,
        run: () => handlers.onOpenSettings(),
      },
      {
        title: "Check for Updates…",
        meta: "Verify latest signed EzHog Desktop release",
        kbd: "",
        run: () => handlers.onCheckUpdates(),
      },
    ];

    let searchSeq = 0;

    const render = (forms: DesktopFormSummary[], query: string, loading: boolean) => {
      list.innerHTML = "";
      const q = query.trim().toLowerCase();

      const matchingCommands = quickCommands.filter(
        (cmd) => !q || cmd.title.toLowerCase().includes(q) || cmd.meta.toLowerCase().includes(q),
      );

      if (matchingCommands.length > 0) {
        const label = document.createElement("div");
        label.className = "ezd-section-label";
        label.textContent = "Quick Actions";
        list.appendChild(label);

        for (const cmd of matchingCommands) {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "ezd-item";
          btn.innerHTML = `
            <div>
              <div class="ezd-item-title"></div>
              <div class="ezd-item-meta"></div>
            </div>
            ${cmd.kbd ? `<span class="ezd-kbd">${cmd.kbd}</span>` : ""}
          `;
          (btn.querySelector(".ezd-item-title") as HTMLElement).textContent = cmd.title;
          (btn.querySelector(".ezd-item-meta") as HTMLElement).textContent = cmd.meta;
          btn.addEventListener("click", () => {
            this.closeModal();
            cmd.run();
          });
          list.appendChild(btn);
        }
      }

      const formsLabel = document.createElement("div");
      formsLabel.className = "ezd-section-label";
      formsLabel.textContent = loading ? "Forms & Responses (Searching…)" : "Your Forms & Responses";
      list.appendChild(formsLabel);

      if (!loading && forms.length === 0) {
        const empty = document.createElement("div");
        empty.className = "ezd-item-meta";
        empty.style.padding = "10px 12px";
        empty.textContent = q
          ? `No forms matched "${query}".`
          : "Sign in or create your first form to see it here.";
        list.appendChild(empty);
      }

      for (const form of forms.slice(0, 12)) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "ezd-item";

        const left = document.createElement("div");
        const titleEl = document.createElement("div");
        titleEl.className = "ezd-item-title";
        titleEl.textContent = form.title;
        const metaEl = document.createElement("div");
        metaEl.className = "ezd-item-meta";
        metaEl.textContent = `${form.status} • ${form.responseCount} response${form.responseCount === 1 ? "" : "s"}`;
        left.appendChild(titleEl);
        left.appendChild(metaEl);

        const right = document.createElement("div");
        right.className = "ezd-btn-row";

        const respBtn = document.createElement("span");
        respBtn.className = "ezd-kbd";
        respBtn.textContent = "Responses";
        right.appendChild(respBtn);

        btn.appendChild(left);
        btn.appendChild(right);
        btn.addEventListener("click", () => {
          this.closeModal();
          handlers.onNavigate(buildFormResponsesPath(form.id));
        });
        list.appendChild(btn);
      }
    };

    const runSearch = async (query: string) => {
      const seq = ++searchSeq;
      render([], query, true);
      try {
        const forms = await handlers.searchForms(query);
        if (seq !== searchSeq) return;
        render(forms, query, false);
      } catch {
        if (seq !== searchSeq) return;
        render([], query, false);
      }
    };

    let debounceTimer: number | undefined;
    input.addEventListener("input", () => {
      window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(() => void runSearch(input.value), 160);
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        this.closeModal();
      }
    });

    void runSearch("");
    window.setTimeout(() => input.focus(), 10);
  }

  public openSettingsModal(handlers: SettingsModalHandlers): void {
    const shadow = this.ensureRoot();
    this.closeModal();

    const prefs = handlers.getPreferences();
    const runtime = handlers.getRuntimeInfo();

    const backdrop = document.createElement("div");
    backdrop.className = "ezd-backdrop";
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) this.closeModal();
    });

    const modal = document.createElement("div");
    modal.className = "ezd-modal";

    const head = document.createElement("div");
    head.className = "ezd-settings-head";
    const heading = document.createElement("h2");
    heading.textContent = "EzHog Desktop Preferences";
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "ezd-link-btn";
    closeBtn.textContent = "Close";
    closeBtn.addEventListener("click", () => this.closeModal());
    head.appendChild(heading);
    head.appendChild(closeBtn);

    const body = document.createElement("div");
    body.className = "ezd-settings-body";

    const makeToggle = (
      title: string,
      desc: string,
      checked: boolean,
      onChange: (next: boolean) => void,
    ) => {
      const row = document.createElement("label");
      row.className = "ezd-toggle-row";
      const copy = document.createElement("div");
      const strong = document.createElement("strong");
      strong.textContent = title;
      const span = document.createElement("span");
      span.textContent = desc;
      copy.appendChild(strong);
      copy.appendChild(span);

      const input = document.createElement("input");
      input.type = "checkbox";
      input.checked = checked;
      input.addEventListener("change", () => onChange(input.checked));

      row.appendChild(copy);
      row.appendChild(input);
      return row;
    };

    body.appendChild(
      makeToggle(
        "Enable Desktop Notifications for New Responses",
        "Show native OS alerts whenever one of your published forms or quizzes receives a submission.",
        prefs.notificationsEnabled,
        (next) => void handlers.onUpdatePreferences({ notificationsEnabled: next }),
      ),
    );

    body.appendChild(
      makeToggle(
        "Pause Notifications",
        "Temporarily mute new response alerts (also synced with the System Tray / Menu Bar).",
        prefs.notificationsPaused,
        (next) => void handlers.onUpdatePreferences({ notificationsPaused: next }),
      ),
    );

    body.appendChild(
      makeToggle(
        "Keep running in System Tray / Menu Bar when window is closed",
        "Closing the window hides EzHog to the background so real-time notifications keep arriving.",
        prefs.keepInTrayOnClose,
        (next) => void handlers.onUpdatePreferences({ keepInTrayOnClose: next }),
      ),
    );

    const linksRow = document.createElement("div");
    linksRow.className = "ezd-links-row";

    const addAction = (label: string, onClick: () => void) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ezd-link-btn";
      btn.textContent = label;
      btn.addEventListener("click", onClick);
      linksRow.appendChild(btn);
    };

    addAction("Account & Billing Settings", () => {
      this.closeModal();
      handlers.onNavigate("/account-management");
    });

    if (runtime?.updaterEnabled !== false) {
      addAction("Check for Updates…", () => {
        this.closeModal();
        handlers.onCheckUpdates();
      });
    }

    addAction("Privacy Policy", () => handlers.onOpenExternal(LEGAL_URLS.privacy));
    addAction("Terms", () => handlers.onOpenExternal(LEGAL_URLS.terms));
    addAction("Security", () => handlers.onOpenExternal(LEGAL_URLS.security));
    addAction("Support", () => handlers.onOpenExternal(`mailto:${LEGAL_URLS.supportEmail}`));

    body.appendChild(linksRow);

    const foot = document.createElement("div");
    foot.className = "ezd-meta-foot";
    const versionStr = runtime ? `EzHog Desktop v${runtime.version} (${runtime.channel})` : "EzHog Desktop";
    foot.innerHTML = `<span>${versionStr}</span><span>Digitronix Tech LLC</span>`;
    body.appendChild(foot);

    modal.appendChild(head);
    modal.appendChild(body);
    backdrop.appendChild(modal);
    shadow.appendChild(backdrop);
    this.activeModal = backdrop;
  }

  public openExportFormSelector(
    forms: DesktopFormSummary[],
    onChoose: (form: DesktopFormSummary) => void,
  ): void {
    const shadow = this.ensureRoot();
    this.closeModal();

    const isLiveStatus = (status: string) => {
      const s = status.trim().toLowerCase();
      return s === "published" || s === "live";
    };

    const sorted = [...forms].sort((a, b) => {
      const aLive = isLiveStatus(a.status) ? 0 : 1;
      const bLive = isLiveStatus(b.status) ? 0 : 1;
      if (aLive !== bLive) return aLive - bLive;
      return b.responseCount - a.responseCount;
    });

    const hasLive = sorted.some((f) => isLiveStatus(f.status));
    let filterMode: "live" | "all" = hasLive ? "live" : "all";

    const backdrop = document.createElement("div");
    backdrop.className = "ezd-backdrop";
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) this.closeModal();
    });

    const modal = document.createElement("div");
    modal.className = "ezd-modal";

    const head = document.createElement("div");
    head.className = "ezd-settings-head";
    const h2 = document.createElement("h2");
    h2.textContent = "Export Responses — Choose Quiz or Form";
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "ezd-link-btn";
    closeBtn.textContent = "Cancel";
    closeBtn.addEventListener("click", () => this.closeModal());
    head.appendChild(h2);
    head.appendChild(closeBtn);

    const searchInput = document.createElement("input");
    searchInput.type = "text";
    searchInput.className = "ezd-palette-input";
    searchInput.placeholder = "Search quizzes or forms by title…";

    const filterRow = document.createElement("div");
    filterRow.className = "ezd-btn-row";
    filterRow.style.padding = "10px 14px 4px";

    const liveBtn = document.createElement("button");
    liveBtn.type = "button";
    liveBtn.textContent = `Live Only (${sorted.filter((f) => isLiveStatus(f.status)).length})`;
    const allBtn = document.createElement("button");
    allBtn.type = "button";
    allBtn.textContent = `All Items (${sorted.length})`;

    const list = document.createElement("div");
    list.className = "ezd-list";

    const renderList = () => {
      liveBtn.className = filterMode === "live" ? "ezd-btn" : "ezd-btn secondary";
      allBtn.className = filterMode === "all" ? "ezd-btn" : "ezd-btn secondary";

      const q = searchInput.value.trim().toLowerCase();
      const visible = sorted.filter((f) => {
        if (filterMode === "live" && !isLiveStatus(f.status)) return false;
        if (q && !f.title.toLowerCase().includes(q)) return false;
        return true;
      });

      list.innerHTML = "";
      if (visible.length === 0) {
        const empty = document.createElement("div");
        empty.className = "ezd-empty";
        empty.textContent = "No matching quizzes or forms found.";
        list.appendChild(empty);
        return;
      }

      for (const form of visible) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "ezd-item";

        const left = document.createElement("div");
        const titleEl = document.createElement("div");
        titleEl.className = "ezd-item-title";
        titleEl.textContent = form.title;
        const metaEl = document.createElement("div");
        metaEl.className = "ezd-item-meta";
        const displayStatus = isLiveStatus(form.status) ? "Live" : form.status;
        metaEl.textContent = `${displayStatus} • ${form.responseCount} response${form.responseCount === 1 ? "" : "s"}`;
        left.appendChild(titleEl);
        left.appendChild(metaEl);

        const right = document.createElement("span");
        right.className = "ezd-kbd";
        right.textContent = "Select →";

        btn.appendChild(left);
        btn.appendChild(right);
        btn.addEventListener("click", () => {
          this.closeModal();
          onChoose(form);
        });
        list.appendChild(btn);
      }
    };

    liveBtn.addEventListener("click", () => {
      filterMode = "live";
      renderList();
    });
    allBtn.addEventListener("click", () => {
      filterMode = "all";
      renderList();
    });
    searchInput.addEventListener("input", () => renderList());
    searchInput.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        this.closeModal();
      }
    });

    filterRow.appendChild(liveBtn);
    filterRow.appendChild(allBtn);

    modal.appendChild(head);
    modal.appendChild(searchInput);
    modal.appendChild(filterRow);
    modal.appendChild(list);
    backdrop.appendChild(modal);
    shadow.appendChild(backdrop);
    this.activeModal = backdrop;

    renderList();
    window.setTimeout(() => searchInput.focus(), 10);
  }

  public openExportPicker(
    formTitle: string,
    onSelect: (format: "csv" | "json") => void,
    onBack?: () => void,
  ): void {
    const shadow = this.ensureRoot();
    this.closeModal();

    const backdrop = document.createElement("div");
    backdrop.className = "ezd-backdrop";
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) this.closeModal();
    });

    const modal = document.createElement("div");
    modal.className = "ezd-modal";

    const head = document.createElement("div");
    head.className = "ezd-settings-head";
    const h2 = document.createElement("h2");
    h2.textContent = `Export Responses: ${formTitle}`;

    const headActions = document.createElement("div");
    headActions.className = "ezd-btn-row";
    if (onBack) {
      const backBtn = document.createElement("button");
      backBtn.type = "button";
      backBtn.className = "ezd-link-btn";
      backBtn.textContent = "← Change Form";
      backBtn.addEventListener("click", () => {
        this.closeModal();
        onBack();
      });
      headActions.appendChild(backBtn);
    }

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "ezd-link-btn";
    closeBtn.textContent = "Cancel";
    closeBtn.addEventListener("click", () => this.closeModal());
    headActions.appendChild(closeBtn);

    head.appendChild(h2);
    head.appendChild(headActions);

    const list = document.createElement("div");
    list.className = "ezd-list";

    const options: Array<{ format: "csv" | "json"; title: string; desc: string }> = [
      {
        format: "csv",
        title: "Export as CSV (.csv)",
        desc: "UTF-8 spreadsheet compatible with Excel, Numbers, and Google Sheets.",
      },
      {
        format: "json",
        title: "Export as JSON (.json)",
        desc: "Structured response data and analytics summary for developers and backups.",
      },
    ];

    for (const opt of options) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ezd-item";
      const left = document.createElement("div");
      const titleEl = document.createElement("div");
      titleEl.className = "ezd-item-title";
      titleEl.textContent = opt.title;
      const metaEl = document.createElement("div");
      metaEl.className = "ezd-item-meta";
      metaEl.textContent = opt.desc;
      left.appendChild(titleEl);
      left.appendChild(metaEl);
      btn.appendChild(left);
      btn.addEventListener("click", () => {
        this.closeModal();
        onSelect(opt.format);
      });
      list.appendChild(btn);
    }

    modal.appendChild(head);
    modal.appendChild(list);
    backdrop.appendChild(modal);
    shadow.appendChild(backdrop);
    this.activeModal = backdrop;
  }

  public openActiveLimitModal(opts: {
    activeLimit?: number;
    planLabel?: string;
    onUpgrade: () => void;
  }): void {
    const shadow = this.ensureRoot();
    this.closeModal();

    const backdrop = document.createElement("div");
    backdrop.className = "ezd-backdrop centered";
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) this.closeModal();
    });

    const modal = document.createElement("div");
    modal.className = "ezd-modal ezd-limit-modal";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");

    const pill = document.createElement("div");
    pill.className = "ezd-limit-pill";
    pill.innerHTML = `
      <svg width="15" height="12" viewBox="0 0 293 221" fill="none" aria-hidden="true">
        <path d="M277.205 111.519C277.963 110.496 278.114 109.087 277.594 107.871C277.075 106.663 276.006 105.906 274.786 105.906H262.803C262.413 105.906 262.175 105.664 262.088 105.52C261.893 105.254 261.85 104.932 261.915 104.618L268.253 76.1442C268.491 75.0249 268.232 73.8331 267.51 72.9876C266.817 72.1098 265.77 71.6992 264.745 71.8924L248.82 74.6384C248.474 74.6867 248.214 74.5176 248.105 74.4209C247.889 74.2277 247.752 73.9298 247.752 73.6399L246.38 30.0519C246.358 28.9084 245.817 27.8455 244.922 27.2335C244.056 26.6296 242.966 26.5571 242.027 27.0161L221.793 37.0494C221.533 37.1944 221.223 37.1702 220.963 37.0252C220.833 36.9286 220.573 36.7354 220.508 36.3006L214.408 0L146.558 46.5514L78.4917 0L72.399 36.3247C72.3268 36.7353 72.0669 36.9286 71.937 37.0252C71.6988 37.1702 71.3956 37.1702 71.1068 37.0252L50.9158 27.0161C49.9629 26.5571 48.8728 26.6296 47.9777 27.2335C47.1042 27.8696 46.5628 28.9084 46.5411 30.0519L45.1695 73.6399C45.1695 73.9298 45.0396 74.2277 44.8231 74.4209C44.7148 74.5176 44.4693 74.6867 44.1012 74.6384L28.1547 71.8924C27.1152 71.6992 26.0902 72.1098 25.39 72.9876C24.6753 73.8331 24.4154 75.0249 24.6536 76.1442L30.9917 104.618C31.0567 104.932 31.0134 105.254 30.8185 105.52C30.7319 105.664 30.4864 105.906 30.0966 105.906H18.1206C16.9006 105.906 15.8322 106.663 15.3052 107.871C14.7855 109.087 14.9371 110.496 15.7023 111.519L33.0131 135.595C33.143 135.789 33.2296 136.03 33.2296 136.232C33.2296 136.739 32.8831 137.27 32.2984 137.27C31.0134 137.27 29.8801 138.124 29.418 139.461C28.9416 140.797 29.2665 142.303 30.2049 143.278L39.7699 153.093C40.203 153.528 40.0731 154.06 40.0081 154.205C39.9648 154.382 39.7482 154.865 39.1563 154.865H32.6232C31.2949 154.865 30.1616 155.759 29.7068 157.144C29.2448 158.505 29.6202 160.019 30.6164 160.961L45.7976 175.318C46.0214 175.544 46.2812 175.737 46.6061 175.882L142.227 220.71C142.595 220.903 143.006 221 143.468 221H149.46C149.915 221 150.326 220.903 150.658 220.734L246.315 175.882C246.626 175.737 246.885 175.544 247.102 175.318L262.283 160.961C263.287 160.019 263.655 158.505 263.2 157.144C262.738 155.759 261.605 154.865 260.276 154.865H253.743C253.159 154.865 252.942 154.382 252.899 154.205C252.827 154.06 252.697 153.528 253.137 153.093L262.673 143.278C263.33 142.617 263.698 141.691 263.698 140.749C263.698 138.8 262.348 137.27 260.608 137.27C260.06 137.27 259.822 136.811 259.757 136.691C259.692 136.522 259.562 136.054 259.887 135.595L277.205 111.519Z" fill="#FF7F23"/>
      </svg>
      <span>EzHog Plan Limit</span>
    `;

    const art = document.createElement("div");
    art.className = "ezd-limit-art";
    art.innerHTML = `
      <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#FF7F23" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M12 2L2 7l10 5 10-5-10-5z"/>
        <path d="M2 17l10 5 10-5"/>
        <path d="M2 12l10 5 10-5"/>
      </svg>
    `;

    const title = document.createElement("h2");
    title.className = "ezd-limit-title";
    title.textContent = "Active Form Limit Reached";

    const desc = document.createElement("p");
    desc.className = "ezd-limit-desc";
    const planText = opts.planLabel ? ` on your ${opts.planLabel} plan` : "";
    desc.textContent =
      typeof opts.activeLimit === "number" && opts.activeLimit > 0
        ? `You have ${opts.activeLimit} active forms${planText}. Please upgrade your plan to publish a new form.`
        : `You have reached your active forms limit${planText}. Please upgrade your plan to publish a new form.`;

    const actions = document.createElement("div");
    actions.className = "ezd-limit-actions";

    const upgradeBtn = document.createElement("button");
    upgradeBtn.type = "button";
    upgradeBtn.className = "ezd-limit-upgrade";
    upgradeBtn.textContent = "Upgrade Plan";
    upgradeBtn.addEventListener("click", () => {
      this.closeModal();
      opts.onUpgrade();
    });

    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "ezd-limit-cancel";
    cancelBtn.textContent = "Not now";
    cancelBtn.addEventListener("click", () => this.closeModal());

    actions.appendChild(upgradeBtn);
    actions.appendChild(cancelBtn);

    modal.appendChild(pill);
    modal.appendChild(art);
    modal.appendChild(title);
    modal.appendChild(desc);
    modal.appendChild(actions);
    backdrop.appendChild(modal);
    shadow.appendChild(backdrop);
    this.activeModal = backdrop;
  }
}
