import { DESKTOP_ROUTES } from "../shared/env";
import { stripLocalePrefix } from "../shared/routing";

const STYLE_ID = "ezhog-desktop-chrome-cleanup";

/**
 * 1. Strips all public marketing headers (.ezhog-shared-header), footers, one-tap floating docks,
 *    cookie banners, and "Download App" CTAs inside EzHog Desktop.
 * 2. Fixes Individual Responses table vertical & horizontal scrolling inside WebView2/WKWebView
 *    by keeping scrollbars visible, removing flex-shrink clipping, and constraining table viewport height
 *    so the horizontal scrollbar is always visible and reachable.
 */
const DESKTOP_CHROME_CSS = `
  /* Hide public marketing header, footer, one-tap dock, cookie consent, and download CTAs inside Desktop */
  .ezhog-shared-header,
  [data-ezhog-cookie-consent],
  [data-cookie-banner],
  [aria-label="Cookie consent"],
  [aria-label="Cookie preferences"],
  .cookie-consent-banner,
  [data-download-app-cta],
  [data-ezhog-marketing-header],
  [data-ezhog-marketing-footer],
  header[data-public-header="true"],
  footer[data-public-footer="true"],
  aside[aria-label*="one-tap" i],
  aside[class*="oneTapDock"],
  footer[class*="accountFooter"] {
    display: none !important;
  }

  /* On login/signup screens, hide marketing "Browse free tools" and store badges */
  a[href*="/download"],
  a[href*="play.google.com/store"],
  a[href*="apps.apple.com"],
  a[href*="/ai-tools/"] {
    display: none !important;
  }

  html {
    overscroll-behavior: none;
  }

  /* Make custom scrollbars always visible on Windows & macOS inside Desktop */
  html[data-ezhog-desktop="true"] .custom-scrollbar,
  html[data-ezhog-desktop="true"] .auto-hide,
  html[data-ezhog-desktop="true"] .scrollbar-thin {
    scrollbar-width: auto !important;
    scrollbar-color: rgba(100, 116, 139, 0.55) rgba(241, 245, 249, 0.9) !important;
  }

  html[data-ezhog-desktop="true"] .custom-scrollbar::-webkit-scrollbar,
  html[data-ezhog-desktop="true"] .auto-hide::-webkit-scrollbar,
  html[data-ezhog-desktop="true"] .scrollbar-thin::-webkit-scrollbar {
    width: 10px !important;
    height: 10px !important;
    display: block !important;
  }

  html[data-ezhog-desktop="true"] .custom-scrollbar::-webkit-scrollbar-track,
  html[data-ezhog-desktop="true"] .auto-hide::-webkit-scrollbar-track,
  html[data-ezhog-desktop="true"] .scrollbar-thin::-webkit-scrollbar-track {
    background: rgba(241, 245, 249, 0.9) !important;
    border-radius: 9999px !important;
  }

  html[data-ezhog-desktop="true"] .custom-scrollbar::-webkit-scrollbar-thumb,
  html[data-ezhog-desktop="true"] .auto-hide::-webkit-scrollbar-thumb,
  html[data-ezhog-desktop="true"] .scrollbar-thin::-webkit-scrollbar-thumb {
    background-color: rgba(100, 116, 139, 0.55) !important;
    border-radius: 9999px !important;
    border: 2px solid transparent !important;
    background-clip: padding-box !important;
  }

  html[data-ezhog-desktop="true"] .custom-scrollbar::-webkit-scrollbar-thumb:hover,
  html[data-ezhog-desktop="true"] .auto-hide::-webkit-scrollbar-thumb:hover,
  html[data-ezhog-desktop="true"] .scrollbar-thin::-webkit-scrollbar-thumb:hover {
    background-color: rgba(71, 85, 105, 0.8) !important;
  }

  /* Fix Individual Responses table vertical + horizontal scrolling */
  html[data-ezhog-desktop="true"] main {
    overflow-y: auto !important;
    min-height: 0 !important;
  }

  html[data-ezhog-desktop="true"] main section:has(table) {
    flex-shrink: 0 !important;
    overflow: visible !important;
  }

  html[data-ezhog-desktop="true"] main section div:has(> table) {
    overflow-x: auto !important;
    overflow-y: auto !important;
    max-height: calc(100vh - 280px) !important;
    overscroll-behavior: contain !important;
    scrollbar-gutter: stable !important;
  }

  html[data-ezhog-desktop="true"] main section div:has(> table) thead th {
    position: sticky;
    top: 0;
    z-index: 2;
    background: #fbfbfb;
  }
`;

function hideCookieConsentBanners(): void {
  // Also hide fixed cookie consent overlays whose text starts with "Your privacy choices"
  const candidates = document.querySelectorAll("div, section, aside");
  for (const el of candidates) {
    if (el.id === "ezhog-desktop-overlay-host" || el.id === "ezhog-desktop-common-header-host") {
      continue;
    }
    const style = window.getComputedStyle(el);
    if (style.position === "fixed") {
      const txt = (el.textContent || "").trim();
      if (
        txt.includes("Your privacy choices") ||
        (txt.includes("Accept all") && txt.includes("Reject non-essential"))
      ) {
        (el as HTMLElement).style.setProperty("display", "none", "important");
      }
    }
  }
}

function wireHorizontalWheelSupport(): void {
  if ((window as unknown as Record<string, unknown>).__ezhogWheelPatched) return;
  (window as unknown as Record<string, unknown>).__ezhogWheelPatched = true;

  document.addEventListener(
    "wheel",
    (event) => {
      const target = event.target as HTMLElement | null;
      const scrollBox = target?.closest("div")?.parentElement
        ? (target.closest("div:has(> table)") as HTMLElement | null)
        : null;
      if (!scrollBox) return;

      // Support Shift + Mouse Wheel for effortless horizontal table scrolling on Windows mice
      if (event.shiftKey && Math.abs(event.deltaY) > 0 && scrollBox.scrollWidth > scrollBox.clientWidth) {
        scrollBox.scrollLeft += event.deltaY;
        event.preventDefault();
      }
    },
    { passive: false },
  );
}

function cleanupWorkspaceToolsAndCreateSubheader(): void {
  const clean = stripLocalePrefix(window.location.pathname);

  // 1. Remove the web "Tools" group (AI Solver / AI Research Tools / AI Quiz Generator) in /workspace sidebar
  if (clean === "/workspace") {
    const aside = document.querySelector("aside");
    if (aside) {
      const buttons = Array.from(aside.querySelectorAll("nav button"));
      for (const btn of buttons) {
        if ((btn.textContent || "").trim().toLowerCase() === "tools") {
          const next = btn.nextElementSibling as HTMLElement | null;
          if (
            next &&
            (next.textContent?.includes("AI Solver") || next.textContent?.includes("AI Quiz Generator"))
          ) {
            const divider = next.nextElementSibling as HTMLElement | null;
            if (divider && divider.querySelector("div.h-px") && (divider.textContent || "").trim() === "") {
              divider.style.setProperty("display", "none", "important");
            }
            next.style.setProperty("display", "none", "important");
          }
          (btn as HTMLElement).style.setProperty("display", "none", "important");
        }
      }
      // Also catch any direct AI tool links in aside nav in case Tools was collapsed/renamed
      const toolLinks = Array.from(
        aside.querySelectorAll('a[href*="/dashboard/solver"], a[href*="/dashboard/research"], a[href*="/dashboard/quiz-generator"]'),
      );
      for (const link of toolLinks) {
        (link as HTMLElement).style.setProperty("display", "none", "important");
      }
    }
  }

  // 2. On /create root screen, hide the redundant "Workspace > Create new item" navigator header
  //    because the common desktop header already sits above it.
  if (clean === "/create") {
    const headers = Array.from(document.querySelectorAll("header"));
    for (const h of headers) {
      if (h.closest("#ezhog-desktop-common-header-host")) continue;
      const breadcrumbButtons = h.querySelectorAll('nav[aria-label="Breadcrumb"] button');
      const txt = (h.textContent || "").trim();
      const isCreateRootHeader =
        (txt.includes("Create new item") && breadcrumbButtons.length <= 1) ||
        txt.includes("Back to Workspace");
      if (isCreateRootHeader) {
        (h as HTMLElement).style.setProperty("display", "none", "important");
      }
    }
  }
}

export function syncDesktopChromeCleanup(): void {
  hideCookieConsentBanners();
  cleanupWorkspaceToolsAndCreateSubheader();

  const clean = stripLocalePrefix(window.location.pathname);
  if (clean === "/" && window.location.hostname.includes("ezhog.com")) {
    const search = window.location.search || "";
    if (!search.includes("desktop_stay=1")) {
      window.location.replace(
        `${window.location.origin}${DESKTOP_ROUTES.login}?next=${encodeURIComponent(DESKTOP_ROUTES.workspace)}`,
      );
    }
  }
}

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

  document.documentElement.dataset.ezhogDesktop = "true";
  wireHorizontalWheelSupport();
  syncDesktopChromeCleanup();
}
