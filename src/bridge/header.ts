import { DESKTOP_ROUTES, isDesktopApp, LEGAL_URLS } from "../shared/env";
import { stripLocalePrefix } from "../shared/routing";
import { checkSessionIdentity, type SessionIdentity } from "./api";
import { desktopRpc } from "./tauri";

const HEADER_HOST_ID = "ezhog-desktop-common-header-host";
const LAYOUT_STYLE_ID = "ezhog-desktop-common-header-layout";

const AUTH_PATHS = new Set([
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/verify-code",
  "/admin-login",
]);

function isAuthRoute(pathname: string): boolean {
  const clean = stripLocalePrefix(pathname);
  return AUTH_PATHS.has(clean);
}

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
    gap: 8px;
    background: transparent;
    border: 0;
    padding: 4px 6px;
    border-radius: 8px;
    cursor: pointer;
    color: #252538;
    font-size: 16px;
    font-weight: 700;
    letter-spacing: -0.02em;
  }
  .brand:hover {
    background: #fff5ee;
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
  private onOpenPalette: () => void;
  private onNavigate: (path: string) => void;

  constructor(opts: {
    onOpenSettings: () => void;
    onOpenPalette: () => void;
    onNavigate: (path: string) => void;
  }) {
    this.onOpenSettings = opts.onOpenSettings;
    this.onOpenPalette = opts.onOpenPalette;
    this.onNavigate = opts.onNavigate;
  }

  public async install(): Promise<void> {
    this.identity = await checkSessionIdentity();
    this.sync();
  }

  public sync(): void {
    if (!isDesktopApp()) return;
    if (isAuthRoute(window.location.pathname) || pageAlreadyHasWorkspaceHeader()) {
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
            <svg width="24" height="19" viewBox="0 0 293 221" fill="none" aria-hidden="true">
              <path d="M277.205 111.519C277.963 110.496 278.114 109.087 277.594 107.871C277.075 106.663 276.006 105.906 274.786 105.906H262.803C262.413 105.906 262.175 105.664 262.088 105.52C261.893 105.254 261.85 104.932 261.915 104.618L268.253 76.1442C268.491 75.0249 268.232 73.8331 267.51 72.9876C266.817 72.1098 265.77 71.6992 264.745 71.8924L248.82 74.6384C248.474 74.6867 248.214 74.5176 248.105 74.4209C247.889 74.2277 247.752 73.9298 247.752 73.6399L246.38 30.0519C246.358 28.9084 245.817 27.8455 244.922 27.2335C244.056 26.6296 242.966 26.5571 242.027 27.0161L221.793 37.0494C221.533 37.1944 221.223 37.1702 220.963 37.0252C220.833 36.9286 220.573 36.7354 220.508 36.3006L214.408 0L146.558 46.5514L78.4917 0L72.399 36.3247C72.3268 36.7353 72.0669 36.9286 71.937 37.0252C71.6988 37.1702 71.3956 37.1702 71.1068 37.0252L50.9158 27.0161C49.9629 26.5571 48.8728 26.6296 47.9777 27.2335C47.1042 27.8696 46.5628 28.9084 46.5411 30.0519L45.1695 73.6399C45.1695 73.9298 45.0396 74.2277 44.8231 74.4209C44.7148 74.5176 44.4693 74.6867 44.1012 74.6384L28.1547 71.8924C27.1152 71.6992 26.0902 72.1098 25.39 72.9876C24.6753 73.8331 24.4154 75.0249 24.6536 76.1442L30.9917 104.618C31.0567 104.932 31.0134 105.254 30.8185 105.52C30.7319 105.664 30.4864 105.906 30.0966 105.906H18.1206C16.9006 105.906 15.8322 106.663 15.3052 107.871C14.7855 109.087 14.9371 110.496 15.7023 111.519L33.0131 135.595C33.143 135.789 33.2296 136.03 33.2296 136.232C33.2296 136.739 32.8831 137.27 32.2984 137.27C31.0134 137.27 29.8801 138.124 29.418 139.461C28.9416 140.797 29.2665 142.303 30.2049 143.278L39.7699 153.093C40.203 153.528 40.0731 154.06 40.0081 154.205C39.9648 154.382 39.7482 154.865 39.1563 154.865H32.6232C31.2949 154.865 30.1616 155.759 29.7068 157.144C29.2448 158.505 29.6202 160.019 30.6164 160.961L45.7976 175.318C46.0214 175.544 46.2812 175.737 46.6061 175.882L142.227 220.71C142.595 220.903 143.006 221 143.468 221H149.46C149.915 221 150.326 220.903 150.658 220.734L246.315 175.882C246.626 175.737 246.885 175.544 247.102 175.318L262.283 160.961C263.287 160.019 263.655 158.505 263.2 157.144C262.738 155.759 261.605 154.865 260.276 154.865H253.743C253.159 154.865 252.942 154.382 252.899 154.205C252.827 154.06 252.697 153.528 253.137 153.093L262.673 143.278C263.33 142.617 263.698 141.691 263.698 140.749C263.698 138.8 262.348 137.27 260.608 137.27C260.06 137.27 259.822 136.811 259.757 136.691C259.692 136.522 259.562 136.054 259.887 135.595L277.205 111.519Z" fill="#FF7F23"/>
            </svg>
            <span>EzHog</span>
          </button>
          <span class="sep">/</span>
          <span class="crumb"></span>
        </div>

        <nav class="center" aria-label="Workspace quick navigation">
          <button type="button" class="nav-btn" id="ezh-nav-workspace">Workspace</button>
          <button type="button" class="nav-btn" id="ezh-nav-create">+ Create</button>
          <button type="button" class="nav-btn" id="ezh-nav-search">Search (Ctrl+K)</button>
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
    shadow.getElementById("ezh-nav-create")?.addEventListener("click", () => {
      this.onNavigate(DESKTOP_ROUTES.create);
    });
    shadow.getElementById("ezh-nav-search")?.addEventListener("click", () => {
      this.onOpenPalette();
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
