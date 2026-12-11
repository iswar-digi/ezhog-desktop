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

  /* Safeguard /workspace desktop layout against soft-nav auth-utilities.css cascade collisions */
  @media (min-width: 1024px) {
    html[data-ezhog-desktop="true"] header button[aria-label*="workspace menu" i] {
      display: none !important;
    }

    html[data-ezhog-desktop="true"] div:has(> main.workspace-main-scroll) {
      display: flex !important;
      flex-direction: row !important;
      min-height: 0 !important;
    }

    html[data-ezhog-desktop="true"] div:has(> main.workspace-main-scroll) > aside {
      position: static !important;
      transform: none !important;
      display: flex !important;
      flex-direction: column !important;
      flex-shrink: 0 !important;
      pointer-events: auto !important;
      z-index: 0 !important;
    }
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

function isDesktopOverlayNode(el: Element): boolean {
  return Boolean(
    el.closest(
      "#ezhog-desktop-overlay-host, #ezhog-desktop-common-header-host, #ezhog-desktop-login-host, #ezhog-desktop-plan-card-host",
    ),
  );
}

function hideElement(el: Element | null | undefined): void {
  if (el instanceof HTMLElement) {
    el.style.setProperty("display", "none", "important");
  }
}

function cleanupAccountSettingsAndBilling(): void {
  const unsupportedToolLabels = new Set([
    "ai quiz generator",
    "quiz generator",
    "ai solver",
    "ai research tools",
  ]);

  // 1. Hide unsupported AI tool links in Account Settings ("Workspace & Tools") & drawer
  const paragraphs = Array.from(document.querySelectorAll("p"));
  for (const p of paragraphs) {
    if (isDesktopOverlayNode(p)) continue;
    const label = (p.textContent || "").trim().toLowerCase();
    if (label === "workspace & tools") {
      const section = p.parentElement;
      if (section) {
        for (const btn of Array.from(section.querySelectorAll("button, a"))) {
          const btnText = (btn.textContent || "").trim().toLowerCase();
          if (unsupportedToolLabels.has(btnText)) {
            hideElement(btn);
          }
        }
      }
    }
  }

  // Fallback for mobile drawer nav buttons pointing to the removed AI tools
  for (const btn of Array.from(document.querySelectorAll("nav button"))) {
    if (isDesktopOverlayNode(btn)) continue;
    const btnText = (btn.textContent || "").trim().toLowerCase();
    if (unsupportedToolLabels.has(btnText)) {
      hideElement(btn);
    }
  }

  // 2. Hide bottom-left "Credit Limit 0/3" card (desktop sidebar & mobile drawer bar)
  const spans = Array.from(document.querySelectorAll("span"));
  for (const span of spans) {
    if (isDesktopOverlayNode(span)) continue;
    const txt = (span.textContent || "").trim().toLowerCase();
    if (txt === "credit limit") {
      const headerRow = span.parentElement;
      const card = headerRow?.parentElement;
      if (card) {
        const hasThemeToggle = Boolean(
          card.querySelector('button[title="System"], button[title="Light"], button[title="Dark"]') ||
            card.querySelector(".grid-cols-3"),
        );
        if (hasThemeToggle) {
          hideElement(headerRow);
          const barRow = headerRow?.nextElementSibling;
          if (barRow && barRow.querySelector(".rounded-full")) {
            hideElement(barRow);
          }
        } else {
          hideElement(card);
        }
      }
    }

    // 3. Hide "Available Credits: 3" inside Billing & Subscription -> Current Plan card
    if (txt === "available credits:" || txt === "available credits") {
      const valueSpan = span.nextElementSibling;
      hideElement(span);
      if (valueSpan && valueSpan.tagName === "SPAN") {
        hideElement(valueSpan);
      }
    }
  }

  // 4. Hide "3 credits per billing cycle." subtitle inside Billing & Subscription -> Current Plan
  for (const h3 of Array.from(document.querySelectorAll("h3"))) {
    if (isDesktopOverlayNode(h3)) continue;
    const heading = (h3.textContent || "").trim().toLowerCase();
    if (heading.startsWith("current plan:")) {
      const subtitle = h3.nextElementSibling;
      if (subtitle && subtitle.tagName === "P") {
        const subText = (subtitle.textContent || "").trim().toLowerCase();
        if (subText.includes("credits per billing cycle") || subText.includes("credit per billing cycle")) {
          hideElement(subtitle);
        }
      }
    }
  }
}

let wsCssCheckTimer: number | null = null;
const WS_CSS_HEAL_KEY = "ezd_ws_css_heal_ts";

function scheduleWorkspaceStylesheetHealthCheck(): void {
  const clean = stripLocalePrefix(window.location.pathname);
  if (clean !== "/workspace" || window.innerWidth < 1024) return;
  if (wsCssCheckTimer !== null) return;

  wsCssCheckTimer = window.setTimeout(() => {
    wsCssCheckTimer = null;
    if (stripLocalePrefix(window.location.pathname) !== "/workspace" || window.innerWidth < 1024) return;

    const mainEl = document.querySelector("main.workspace-main-scroll") as HTMLElement | null;
    const createBtn = document.querySelector('a[data-workspace-create="primary"]') as HTMLElement | null;
    if (!mainEl || !createBtn) return;

    const createBg = window.getComputedStyle(createBtn).backgroundColor;
    const mainPadLeft = parseFloat(window.getComputedStyle(mainEl).paddingLeft || "0");
    const isBroken = createBg === "rgba(0, 0, 0, 0)" || createBg === "transparent" || mainPadLeft < 40;
    if (!isBroken) return;

    try {
      const lastHeal = Number(sessionStorage.getItem(WS_CSS_HEAL_KEY) || "0");
      if (Date.now() - lastHeal < 15000) return;
      sessionStorage.setItem(WS_CSS_HEAL_KEY, String(Date.now()));
    } catch {
      // Proceed even if sessionStorage is unavailable
    }
    window.location.replace(window.location.href);
  }, 300);
}

export interface ActiveLimitToastInfo {
  limit?: number;
  plan?: string;
  message: string;
}

type ActiveLimitHandler = (info: ActiveLimitToastInfo) => void;
let activeLimitHandler: ActiveLimitHandler | null = null;
let lastActiveLimitToastAt = 0;

export function setActiveLimitReachedHandler(handler: ActiveLimitHandler | null): void {
  activeLimitHandler = handler;
}

function parseActiveLimitToastMessage(text: string): ActiveLimitToastInfo | null {
  const normalized = text.trim();
  if (!normalized) return null;

  const isActiveLimitToast =
    /supports\s+up\s+to\s+\d+\s+active/i.test(normalized) ||
    /limit\s+of\s+\d+\s+active\s+(?:published\s+)?forms?/i.test(normalized) ||
    /active\s+(?:published\s+)?forms?\s+limit/i.test(normalized);
  if (!isActiveLimitToast) return null;

  const countMatch =
    normalized.match(/supports\s+up\s+to\s+(\d+)\s+active/i) ||
    normalized.match(/limit\s+of\s+(\d+)\s+active/i);
  const limit = countMatch?.[1] ? Number(countMatch[1]) : undefined;

  const planMatch = normalized.match(/your\s+([a-z0-9 _-]+?)\s+plan\s+supports/i);
  const rawPlan = planMatch?.[1]?.trim();
  const plan = rawPlan
    ? rawPlan.replace(/\b\w/g, (c) => c.toUpperCase())
    : undefined;

  return {
    limit: typeof limit === "number" && Number.isFinite(limit) && limit > 0 ? limit : undefined,
    plan,
    message: normalized,
  };
}

export function interceptActiveFormLimitToasts(): void {
  const candidates = Array.from(document.querySelectorAll("[data-sonner-toast]"));
  for (const toastEl of candidates) {
    if (isDesktopOverlayNode(toastEl)) continue;
    const text = (toastEl.textContent || "").trim();
    const info = parseActiveLimitToastMessage(text);
    if (!info) continue;

    // Suppress the corner red error toast so only the centered upgrade popup is shown
    if (toastEl instanceof HTMLElement) {
      toastEl.style.setProperty("display", "none", "important");
      toastEl.style.setProperty("opacity", "0", "important");
      toastEl.style.setProperty("pointer-events", "none", "important");
    }

    const el = toastEl as HTMLElement;
    if (el.dataset.ezdLimitHandled === "1") continue;
    el.dataset.ezdLimitHandled = "1";

    const now = Date.now();
    if (now - lastActiveLimitToastAt < 1500) continue;
    lastActiveLimitToastAt = now;

    activeLimitHandler?.(info);
  }
}

export function syncDesktopChromeCleanup(): void {
  hideCookieConsentBanners();
  cleanupWorkspaceToolsAndCreateSubheader();
  cleanupAccountSettingsAndBilling();
  interceptActiveFormLimitToasts();
  scheduleWorkspaceStylesheetHealthCheck();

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
