export type ParsedDeepLink =
  | { kind: "auth-handoff"; handoff: string; next: string }
  | { kind: "auth-code"; code: string; next: string }
  | { kind: "billing-refresh"; sessionId?: string }
  | { kind: "form-responses"; formId: string }
  | { kind: "navigate"; path: string }
  | { kind: "unknown"; raw: string };

export type UrlClassification =
  | "in-app"
  | "oauth-external"
  | "stripe-external"
  | "external-browser"
  | "deep-link"
  | "blob-or-data";

const OAUTH_HOSTS = [
  "accounts.google.com",
  "appleid.apple.com",
  "login.microsoftonline.com",
  "login.live.com",
  "www.linkedin.com",
  "api.login.yahoo.com",
  "www.facebook.com",
];

const STRIPE_HOSTS = ["checkout.stripe.com", "billing.stripe.com"];

const SUPPORTED_LOCALE_SEGMENT = /^(?:en|ja|es|fr|de|pt|ar|zh-Hans)$/i;

export function sanitizeInternalPath(raw?: string | null, fallback = "/workspace"): string {
  const candidate = String(raw ?? "").trim();
  if (!candidate || !candidate.startsWith("/") || candidate.startsWith("//")) {
    return fallback;
  }
  if (candidate.includes("\r") || candidate.includes("\n")) {
    return fallback;
  }
  return candidate;
}

export function stripLocalePrefix(pathname: string): string {
  const normalized = pathname.startsWith("/") ? pathname : `/${pathname}`;
  const parts = normalized.split("/");
  if (parts.length >= 2 && SUPPORTED_LOCALE_SEGMENT.test(parts[1])) {
    const rest = `/${parts.slice(2).join("/")}`;
    return rest === "/" ? "/" : rest.replace(/\/+$/, "");
  }
  return normalized === "/" ? "/" : normalized.replace(/\/+$/, "");
}

const AUTH_ROUTE_PATHS = new Set([
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/verify-code",
  "/admin-login",
]);

export function isAuthRoutePath(pathname: string): boolean {
  return AUTH_ROUTE_PATHS.has(stripLocalePrefix(pathname));
}

export function extractActiveItemIdFromPath(pathname: string): string | null {
  const withoutLocale = stripLocalePrefix(pathname);
  const match = withoutLocale.match(/^\/item\/([A-Za-z0-9_-]+)(?:\/|$)/);
  if (match?.[1]) {
    return match[1];
  }
  const formsMatch = withoutLocale.match(/^\/forms\/([A-Za-z0-9_-]+)(?:\/|$)/);
  return formsMatch?.[1] ?? null;
}

export function buildShareUrl(publicId: string, appOrigin = "https://app.ezhog.com"): string {
  const base = appOrigin.replace(/\/+$/, "");
  return `${base}/play/${encodeURIComponent(publicId)}`;
}

export function buildFormResponsesPath(formId: string): string {
  return `/item/${encodeURIComponent(formId)}/results/responses`;
}

export function parseDesktopDeepLink(rawUrl: string): ParsedDeepLink {
  const trimmed = String(rawUrl || "").trim();
  if (!trimmed.toLowerCase().startsWith("ezhog://")) {
    return { kind: "unknown", raw: trimmed };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { kind: "unknown", raw: trimmed };
  }

  const host = parsed.hostname.toLowerCase();
  const pathname = parsed.pathname.replace(/\/+$/, "");
  const route = pathname ? `${host}${pathname}` : host;

  // 1. Live EzHog encrypted handoff: ezhog://auth-callback?handoff=...&next=/workspace
  if (route === "auth-callback" || route === "auth/callback") {
    const handoff = parsed.searchParams.get("handoff")?.trim();
    const code = parsed.searchParams.get("code")?.trim();
    const rawNext = sanitizeInternalPath(parsed.searchParams.get("next"), "/workspace");
    const cleanNextPath = stripLocalePrefix(rawNext.split("?")[0] || "/");
    const next = cleanNextPath === "/login" || cleanNextPath === "/signup" ? "/workspace" : rawNext;

    if (handoff) {
      return { kind: "auth-handoff", handoff, next };
    }
    if (code) {
      return { kind: "auth-code", code, next };
    }
  }

  // 2. Stripe billing return: ezhog://billing/refresh?session_id=...
  if (route === "billing/refresh" || route === "billing-refresh") {
    const sessionId = parsed.searchParams.get("session_id")?.trim() || undefined;
    return { kind: "billing-refresh", sessionId };
  }

  // 3. Direct form responses link: ezhog://forms/<id>/responses or ezhog://item/<id>/responses
  const formMatch = route.match(/^(?:forms|item)\/([A-Za-z0-9_-]+)\/responses$/);
  if (formMatch?.[1]) {
    return { kind: "form-responses", formId: formMatch[1] };
  }

  // 4. Generic workspace open: ezhog://open?path=/create or ezhog://create
  if (route === "open") {
    const target = sanitizeInternalPath(parsed.searchParams.get("path"), "/workspace");
    return { kind: "navigate", path: target };
  }
  if (route === "create" || route === "workspace" || route === "dashboard" || route === "settings") {
    const mapped = route === "settings" ? "/account-management" : `/${route}`;
    return { kind: "navigate", path: mapped };
  }

  return { kind: "unknown", raw: trimmed };
}

export function classifyUrl(
  rawUrl: string,
  appOrigin = "https://app.ezhog.com",
): UrlClassification {
  const trimmed = String(rawUrl || "").trim();
  if (!trimmed) return "in-app";

  if (trimmed.startsWith("blob:") || trimmed.startsWith("data:")) {
    return "blob-or-data";
  }
  if (trimmed.toLowerCase().startsWith("ezhog://")) {
    return "deep-link";
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed, appOrigin);
  } catch {
    return "external-browser";
  }

  if (parsed.protocol === "about:" || parsed.protocol === "blob:" || parsed.protocol === "data:") {
    return "blob-or-data";
  }

  if (parsed.protocol === "mailto:" || parsed.protocol === "tel:") {
    return "external-browser";
  }

  if (parsed.searchParams.get("mobile_oauth") === "1" || parsed.searchParams.get("desktop_external") === "1") {
    return "oauth-external";
  }

  const host = parsed.hostname.toLowerCase();

  if (STRIPE_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))) {
    return "stripe-external";
  }

  if (OAUTH_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))) {
    return "oauth-external";
  }

  let appHost = "app.ezhog.com";
  try {
    appHost = new URL(appOrigin).hostname.toLowerCase();
  } catch {
    // keep default
  }

  const isAllowedAppHost =
    host === appHost ||
    host === "app.ezhog.com" ||
    host === "test2.app.ezhog.com" ||
    host === "tauri.localhost" ||
    host === "localhost" ||
    host === "127.0.0.1";

  if (!isAllowedAppHost) {
    return "external-browser";
  }

  // Public player links (/play/...) and legal pages open in the external OS browser
  // so form previews and marketing/legal links never hijack the desktop app window.
  const pathNoLocale = stripLocalePrefix(parsed.pathname);
  if (
    pathNoLocale.startsWith("/play/") ||
    pathNoLocale === "/privacy-policy" ||
    pathNoLocale === "/terms" ||
    pathNoLocale === "/security"
  ) {
    return "external-browser";
  }

  return "in-app";
}
