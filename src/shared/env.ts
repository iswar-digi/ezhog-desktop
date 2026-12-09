export type DesktopOAuthMode = "auto" | "desktop" | "mobile-handoff";

function readBuildEnv(key: string): string | undefined {
  const globalEnv = (globalThis as Record<string, unknown>).__EZHOG_BUILD_ENV__ as
    | Record<string, string | undefined>
    | undefined;
  if (globalEnv && typeof globalEnv[key] === "string") {
    return globalEnv[key];
  }
  const viteEnv = (import.meta as unknown as { env?: Record<string, string | undefined> })?.env;
  return viteEnv?.[key];
}

export const EZHOG_APP_ORIGIN = (
  readBuildEnv("VITE_EZHOG_APP_ORIGIN") || "https://app.ezhog.com"
).replace(/\/+$/, "");

export const EZHOG_MARKETING_ORIGIN = (
  readBuildEnv("VITE_EZHOG_MARKETING_ORIGIN") || "https://www.ezhog.com"
).replace(/\/+$/, "");

export const EZHOG_API_ORIGIN = (
  readBuildEnv("VITE_EZHOG_API_ORIGIN") || "https://api.ezhog.com"
).replace(/\/+$/, "");

export const DESKTOP_OAUTH_MODE: DesktopOAuthMode = (() => {
  const raw = readBuildEnv("VITE_EZHOG_DESKTOP_OAUTH_MODE");
  if (raw === "desktop" || raw === "mobile-handoff" || raw === "auto") {
    return raw;
  }
  return "auto";
})();

export const LEGAL_URLS = {
  privacy: `${EZHOG_MARKETING_ORIGIN}/privacy-policy/`,
  terms: `${EZHOG_MARKETING_ORIGIN}/terms/`,
  security: `${EZHOG_MARKETING_ORIGIN}/security/`,
  download: `${EZHOG_MARKETING_ORIGIN}/download`,
  supportEmail: "social@ezhog.com",
} as const;

export const DESKTOP_ROUTES = {
  workspace: "/workspace",
  login: "/login",
  create: "/create",
  settings: "/account-management",
  pricing: "/pricing",
} as const;

/**
 * Cleanly detects whether the UI is currently running inside the EzHog Tauri v2 desktop app.
 * Safe in both browser and SSR environments.
 */
export function isDesktopApp(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

/**
 * Compile-time toggle for future sandboxed Mac App Store builds.
 * False for Direct Website .dmg and Microsoft Store (0% commission Stripe billing).
 */
export function isMacAppStoreBuild(): boolean {
  return readBuildEnv("VITE_MAC_APP_STORE") === "true";
}

/**
 * Compile-time toggle for Microsoft Store builds (disables self-updater).
 */
export function isMicrosoftStoreBuild(): boolean {
  return readBuildEnv("VITE_MICROSOFT_STORE") === "true";
}

export function isMacOS(): boolean {
  if (typeof navigator === "undefined") return false;
  return /Mac|Macintosh|MacIntel/i.test(navigator.platform || navigator.userAgent);
}
