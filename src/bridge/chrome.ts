import { DESKTOP_ROUTES } from "../shared/env";
import { stripLocalePrefix } from "../shared/routing";

const STYLE_ID = "ezhog-desktop-chrome-cleanup";

/**
 * Strips public marketing headers, public footers, cookie banners, and "Download App" CTAs
 * when EzHog runs inside the native Tauri desktop app, and boots straight into the workspace.
 */
const DESKTOP_CHROME_CSS = `
  /* Hide public marketing headers, footers, cookie consent dialogs, and download banners inside Desktop */
  [data-ezhog-cookie-consent],
  [data-cookie-banner],
  [aria-label="Cookie consent"],
  [aria-label="Cookie preferences"],
  .cookie-consent-banner,
  [data-download-app-cta],
  [data-ezhog-marketing-header],
  [data-ezhog-marketing-footer],
  header[data-public-header="true"],
  footer[data-public-footer="true"] {
    display: none !important;
  }

  /* On login/signup screens, hide marketing "Browse free tools", top marketing nav, and cookie footer chrome */
  a[href*="/download"],
  a[href*="play.google.com/store"],
  a[href*="apps.apple.com"],
  a[href*="/ai-tools/"] {
    display: none !important;
  }

  /* Native app feel: smooth scrollbars and crisp rendering */
  html {
    overscroll-behavior: none;
  }
`;

export function installDesktopChromeCleanup(): void {
  const applyStyles = () => {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = DESKTOP_CHROME_CSS;
    (document.head || document.documentElement).appendChild(style);
  };

  if (document.head) {
    applyStyles();
  } else {
    document.addEventListener("DOMContentLoaded", applyStyles, { once: true });
  }

  // Mark root element so EzHog web components detect Desktop immediately
  document.documentElement.dataset.ezhogDesktop = "true";

  // Never land on the public marketing homepage "/" inside Desktop — route to /login?next=/workspace
  // (which opens the login screen when signed out, or immediately forwards to /workspace when signed in).
  const normalizedPath = stripLocalePrefix(window.location.pathname);
  if (normalizedPath === "/" && window.location.hostname.includes("ezhog.com")) {
    const search = window.location.search || "";
    if (!search.includes("desktop_stay=1")) {
      window.location.replace(
        `${window.location.origin}${DESKTOP_ROUTES.login}?next=${encodeURIComponent(DESKTOP_ROUTES.workspace)}`,
      );
    }
  }
}
