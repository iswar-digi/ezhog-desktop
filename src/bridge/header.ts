import { renderEzHogMarkSvg } from "../shared/brand";
import { DESKTOP_ROUTES, isDesktopApp, LEGAL_URLS } from "../shared/env";
import { isAuthRoutePath, stripLocalePrefix } from "../shared/routing";
import { checkSessionIdentity, type SessionIdentity } from "./api";
import { desktopRpc } from "./tauri";

const HEADER_HOST_ID = "ezhog-desktop-common-header-host";
const LAYOUT_STYLE_ID = "ezhog-desktop-common-header-layout";

function pageAlreadyHasWorkspaceHeader(): boolean {
  const clean = stripLocalePrefix(window.location.pathname);
  if (clean === "/workspace") {
    return true;
  }
  // If QuizBuilderAppHeader is already mounted on the page (e.g. templates in workspace mode)
  const headers = Array.from(document.querySelectorAll("header"));
  return headers.some((h) => {
    const text = (h.textContent || "").toLowerCase();
    return text.includes("view plans") && !h.closest(`#${HEADER_HOST_ID}`);
  });
}

function getPageLabel(pathname: string): string {
  const clean = stripLocalePrefix(pathname);
  if (clean === "/create") return "Create Form / Quiz";
  if (clean.includes("/results/responses")) return "Individual Responses";
  if (clean.includes("/results")) return "Results & Analytics";
  if (clean.includes("/connect")) return "Integrations";
  if (clean.includes("/share")) return "Share";
  if (clean.includes("/edit")) return "Form Editor";
  if (clean.startsWith("/account-management")) return "Account & Billing";
  if (clean.startsWith("/pricing")) return "Plans & Pricing";
  if (clean.startsWith("/ai-tools-dashboard")) return "AI Tools";
  if (clean.startsWith("/settings")) return "Settings";
  return "Workspace";
}

const HEADER_STYLES = `
  :host {
    all: initial;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
  }
  * { box-sizing: border-box; }
  .bar {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    height: 56px;
    z-index: 2147483000;
    display: grid;
    grid-template-columns: auto 1fr auto;
    align-items: center;
    gap: 16px;
    padding: 0 24px;
    background: #ffffff;
    border-bottom: 1px solid rgba(37, 37, 56, 0.1);
    box-shadow: 0 2px 10px rgba(37, 37, 56, 0.08);
    color: #252538;
  }
  .left {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .brand {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    background: transparent;
    border: 0;
    padding: 4px 6px;
    border-radius: 8px;
    cursor: pointer;
    color: #252538;
    font-size: 16px;
    font-weight: 600;
    letter-spacing: -0.01em;
    outline: none;
  }
  .brand:hover {
    opacity: 0.85;
  }
  .sep {
    color: #cbd5e1;
    font-size: 14px;
  }
  .crumb {
    font-size: 13px;
    font-weight: 600;
    color: #64748b;
  }
  .center {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }
  .nav-btn {
    border: 0;
    background: transparent;
    color: #475569;
    font-size: 13px;
    font-weight: 500;
    padding: 6px 10px;
    border-radius: 8px;
    cursor: pointer;
  }
  .nav-btn:hover {
    background: #f8fafc;
    color: #ff7f23;
  }
  .right {
    display: flex;
    align-items: center;
    gap: 12px;
    position: relative;
  }
  .plans-btn {
    height: 30px;
    padding: 0 12px;
    border-radius: 8px;
    border: 0;
    background: rgba(255, 127, 35, 0.16);
    color: #ff7f23;
    font-size: 12.5px;
    font-weight: 600;
    cursor: pointer;
  }
  .plans-btn:hover {
    background: rgba(255, 127, 35, 0.25);
  }
  .avatar-btn {
    width: 34px;
    height: 34px;
    border-radius: 999px;
    border: 1px solid #e2e8f0;
    background: #f1f5f9;
    color: #334155;
    font-size: 13px;
    font-weight: 700;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .avatar-btn:hover {
    border-color: #ff7f23;
  }
  .menu {
    position: absolute;
    top: 44px;
    right: 0;
    width: 230px;
    background: #ffffff;
    border: 1px solid #e2e8f0;
    border-radius: 14px;
    box-shadow: 0 16px 40px rgba(15, 23, 42, 0.16);
    padding: 6px;
    display: none;
    flex-direction: column;
    gap: 2px;
    z-index: 2147483001;
  }
  .menu.open {
    display: flex;
  }
  .menu-user {
    padding: 8px 10px 10px;
    border-bottom: 1px solid #f1f5f9;
    margin-bottom: 4px;
  }
  .menu-user strong {
    display: block;
    font-size: 13px;
    color: #0f172a;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .menu-user span {
    display: block;
    font-size: 11px;
    color: #64748b;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .menu-item {
    border: 0;
    background: transparent;
    color: #334155;
    font-size: 13px;
    font-weight: 500;
    text-align: left;
    padding: 8px 10px;
    border-radius: 8px;
    cursor: pointer;
    width: 100%;
  }
  .menu-item:hover {
    background: #fff5ee;
    color: #ff7f23;
  }
  .menu-item.danger:hover {
    background: #fef2f2;
    color: #dc2626;
  }
`;

export class DesktopCommonHeaderController {
  private identity: SessionIdentity | null = null;
  private menuOpen = false;
  private onOpenSettings: () => void;
  private onNavigate: (path: string) => void;

  constructor(opts: {
    onOpenSettings: () => void;
    onOpenPalette?: () => void;
    onNavigate: (path: string) => void;
  }) {
    this.onOpenSettings = opts.onOpenSettings;
    this.onNavigate = opts.onNavigate;
  }

  public async install(): Promise<void> {
    this.identity = await checkSessionIdentity();
    this.sync();
  }

  public sync(): void {
    if (!isDesktopApp()) return;
    if (isAuthRoutePath(window.location.pathname) || pageAlreadyHasWorkspaceHeader()) {
      this.unmount();
      return;
    }
    this.mountOrUpdate();
  }

  private unmount(): void {
    document.getElementById(HEADER_HOST_ID)?.remove();
    document.getElementById(LAYOUT_STYLE_ID)?.remove();
    delete document.documentElement.dataset.ezhogCommonHeader;
  }

  private mountOrUpdate(): void {
    document.documentElement.dataset.ezhogCommonHeader = "true";

    if (!document.getElementById(LAYOUT_STYLE_ID)) {
      const style = document.createElement("style");
      style.id = LAYOUT_STYLE_ID;
      // Push down page shell cleanly by 56px and keep full-height frames inside the remaining viewport
      style.textContent = `
        html[data-ezhog-common-header="true"] body {
          padding-top: 56px !important;
        }
        html[data-ezhog-common-header="true"] .h-screen,
        html[data-ezhog-common-header="true"] .quiz-builder-app-interactions.h-screen {
          height: calc(100vh - 56px) !important;
          min-height: 0 !important;
        }
      `;
      (document.head || document.documentElement).appendChild(style);
    }

    let host = document.getElementById(HEADER_HOST_ID);
    if (!host) {
      host = document.createElement("div");
      host.id = HEADER_HOST_ID;
      (document.body || document.documentElement).prepend(host);
    }

    const shadow = host.shadowRoot || host.attachShadow({ mode: "open" });
    const initial = (
      this.identity?.name?.trim()?.[0] ||
      this.identity?.email?.trim()?.[0] ||
      "U"
    ).toUpperCase();
    const displayName = this.identity?.name || "EzHog Account";
    const displayEmail = this.identity?.email || "";
    const pageLabel = getPageLabel(window.location.pathname);

    shadow.innerHTML = `
      <style>${HEADER_STYLES}</style>
      <header class="bar" role="banner">
        <div class="left">
          <button type="button" class="brand" id="ezh-brand" title="Go to Workspace">
            ${renderEzHogMarkSvg(28, 21)}
            <span>EzHog</span>
          </button>
          <span class="sep">/</span>
          <span class="crumb"></span>
        </div>

        <nav class="center" aria-label="Workspace quick navigation">
          <button type="button" class="nav-btn" id="ezh-nav-workspace">Workspace</button>
        </nav>

        <div class="right">
          <button type="button" class="plans-btn" id="ezh-view-plans">View plans</button>
          <button type="button" class="avatar-btn" id="ezh-avatar" aria-label="Account menu"></button>
          <div class="menu" id="ezh-menu" role="menu">
            <div class="menu-user">
              <strong id="ezh-user-name"></strong>
              <span id="ezh-user-email"></span>
            </div>
            <button type="button" class="menu-item" id="ezh-menu-workspace">Workspace Dashboard</button>
            <button type="button" class="menu-item" id="ezh-menu-billing">Account &amp; Billing</button>
            <button type="button" class="menu-item" id="ezh-menu-desktop-prefs">Desktop Preferences</button>
            <button type="button" class="menu-item" id="ezh-menu-support">Support</button>
            <button type="button" class="menu-item danger" id="ezh-menu-logout">Sign Out</button>
          </div>
        </div>
      </header>
    `;

    (shadow.querySelector(".crumb") as HTMLElement).textContent = pageLabel;
    (shadow.getElementById("ezh-avatar") as HTMLElement).textContent = initial;
    (shadow.getElementById("ezh-user-name") as HTMLElement).textContent = displayName;
    (shadow.getElementById("ezh-user-email") as HTMLElement).textContent = displayEmail;

    const menuEl = shadow.getElementById("ezh-menu") as HTMLElement;
    const toggleMenu = (open?: boolean) => {
      this.menuOpen = typeof open === "boolean" ? open : !this.menuOpen;
      menuEl.classList.toggle("open", this.menuOpen);
    };

    shadow.getElementById("ezh-brand")?.addEventListener("click", () => {
      this.onNavigate(DESKTOP_ROUTES.workspace);
    });
    shadow.getElementById("ezh-nav-workspace")?.addEventListener("click", () => {
      this.onNavigate(DESKTOP_ROUTES.workspace);
    });
    shadow.getElementById("ezh-view-plans")?.addEventListener("click", () => {
      this.onNavigate(DESKTOP_ROUTES.pricing);
    });
    shadow.getElementById("ezh-avatar")?.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleMenu();
    });
    shadow.getElementById("ezh-menu-workspace")?.addEventListener("click", () => {
      toggleMenu(false);
      this.onNavigate(DESKTOP_ROUTES.workspace);
    });
    shadow.getElementById("ezh-menu-billing")?.addEventListener("click", () => {
      toggleMenu(false);
      this.onNavigate(DESKTOP_ROUTES.settings);
    });
    shadow.getElementById("ezh-menu-desktop-prefs")?.addEventListener("click", () => {
      toggleMenu(false);
      this.onOpenSettings();
    });
    shadow.getElementById("ezh-menu-support")?.addEventListener("click", () => {
      toggleMenu(false);
      void desktopRpc.openExternalUrl(`mailto:${LEGAL_URLS.supportEmail}`);
    });
    shadow.getElementById("ezh-menu-logout")?.addEventListener("click", async () => {
      toggleMenu(false);
      try {
        await fetch(`${window.location.origin}/api/auth/logout`, {
          method: "POST",
          credentials: "include",
        });
      } catch {
        // Proceed to login screen
      }
      await desktopRpc.saveSessionMeta(null);
      this.onNavigate(`${DESKTOP_ROUTES.login}?next=${encodeURIComponent(DESKTOP_ROUTES.workspace)}`);
    });

    document.addEventListener(
      "click",
      () => {
        if (this.menuOpen) toggleMenu(false);
      },
      { once: true },
    );
  }
}
