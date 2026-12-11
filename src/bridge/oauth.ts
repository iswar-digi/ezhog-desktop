import {
  DESKTOP_OAUTH_MODE,
  DESKTOP_ROUTES,
  EZHOG_API_ORIGIN,
  EZHOG_APP_ORIGIN,
} from "../shared/env";
import { parseDesktopDeepLink, sanitizeInternalPath, stripLocalePrefix } from "../shared/routing";
import { desktopRpc } from "./tauri";
import type { DesktopOverlayUI } from "./ui";

const PROVIDER_LABELS: Record<string, string> = {
  web: "EzHog",
  google: "Google",
  apple: "Apple",
  facebook: "Facebook",
  "azure-ad": "Microsoft",
  linkedin: "LinkedIn",
  yahoo: "Yahoo",
};

export function formatProviderLabel(provider: string): string {
  const key = provider.trim().toLowerCase();
  return PROVIDER_LABELS[key] || (key ? key.charAt(0).toUpperCase() + key.slice(1) : "Browser");
}

function resolveCurrentAppOrigin(): string {
  return typeof window !== "undefined" && window.location.origin.startsWith("http")
    ? window.location.origin
    : EZHOG_APP_ORIGIN;
}

export function clearClientAuthMutationCookies(): void {
  if (typeof document === "undefined" || typeof window === "undefined") return;
  const names = [
    "ezhog_auth_mutation_intent_v2",
    "ezhog_auth_mutation_sequence_v2",
    "ezhog_auth_mutation_intent",
    "ezhog_auth_mutation_sequence",
  ];
  const host = window.location.hostname;
  const domains = new Set<string>([""]);
  if (host === "ezhog.com" || host.endsWith(".ezhog.com")) {
    domains.add("; Domain=.ezhog.com");
    domains.add(`; Domain=${host}`);
  }
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  for (const name of names) {
    for (const domainAttr of domains) {
      document.cookie = `${name}=; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax${domainAttr}${secure}`;
    }
  }
}

const SOCIAL_PROVIDER_PATTERNS: Array<{ provider: string; match: RegExp }> = [
  { provider: "google", match: /\bgoogle\b/i },
  { provider: "apple", match: /\bapple\b/i },
  { provider: "azure-ad", match: /\bmicrosoft\b/i },
  { provider: "facebook", match: /\bfacebook\b/i },
  { provider: "linkedin", match: /\blinkedin\b/i },
  { provider: "yahoo", match: /\byahoo\b/i },
];

export function buildExternalOAuthStartUrl(
  provider = "web",
  nextPath = DESKTOP_ROUTES.workspace,
): string {
  const safeNext = sanitizeInternalPath(nextPath, DESKTOP_ROUTES.workspace);
  if (DESKTOP_OAUTH_MODE === "desktop") {
    return `${EZHOG_API_ORIGIN}/api/auth/desktop/start?provider=${encodeURIComponent(provider)}&next=${encodeURIComponent(safeNext)}`;
  }
  // Open the live /login/ page with mobile_oauth=1, next=/workspace, and marketingReturnTo=/:
  // - If unauthenticated, user picks any sign-in method (Google, Facebook, Apple, Email, etc.)
  //   on app.ezhog.com, and live LoginPage automatically redirects to /api/auth/mobile-handoff
  //   -> ezhog://auth-callback ("Open EzHog?") upon completion.
  // - If already authenticated in Chrome, live LoginPage immediately forwards to mobile-handoff
  //   -> ezhog://auth-callback to sign in the desktop app.
  const origin = resolveCurrentAppOrigin();
  const params = new URLSearchParams({
    mobile_oauth: "1",
    next: safeNext,
    marketingReturnTo: "/",
  });
  return `${origin}/login/?${params.toString()}`;
}

export class DesktopOAuthController {
  private ui: DesktopOverlayUI;
  private activeHandoffToken: string | null = null;
  private recentHandoffs = new Map<string, number>();

  constructor(ui: DesktopOverlayUI) {
    this.ui = ui;
  }

  public install(): void {
    // 1. Intercept social login button clicks on /login or /signup before NextAuth tries an embedded WebView redirect
    document.addEventListener(
      "click",
      (event) => {
        const path = stripLocalePrefix(window.location.pathname);
        if (path !== "/login" && path !== "/signup") return;

        const target = event.target as HTMLElement | null;
        const button = target?.closest("button, a") as HTMLElement | null;
        if (!button) return;

        // Ignore form submit buttons (email + password works natively inside WebView!)
        if (button instanceof HTMLButtonElement && button.type === "submit") return;

        const labelText = [
          button.getAttribute("aria-label") || "",
          button.getAttribute("data-provider") || "",
          button.textContent || "",
        ]
          .join(" ")
          .trim();

        const matched = SOCIAL_PROVIDER_PATTERNS.find((entry) => entry.match.test(labelText));
        if (!matched) return;

        // Only intercept if this looks like a social sign-in button (not a footer/help link)
        const inFooter = Boolean(button.closest("footer"));
        if (inFooter) return;

        event.preventDefault();
        event.stopImmediatePropagation();
        void this.startExternalBrowserSignIn(matched.provider);
      },
      true,
    );

    // 2. If shell forwarded ?desktop_handoff=... or ?desktop_code=... from cold start, redeem immediately
    const params = new URLSearchParams(window.location.search);
    const pendingHandoff = params.get("desktop_handoff")?.trim();
    if (pendingHandoff) {
      const next = sanitizeInternalPath(params.get("next"), DESKTOP_ROUTES.workspace);
      try {
        const cleaned = new URL(window.location.href);
        cleaned.searchParams.delete("desktop_handoff");
        window.history.replaceState({}, "", cleaned.toString());
      } catch {
        // Ignore history cleanup errors
      }
      void this.redeemMobileHandoff(pendingHandoff, next);
      return;
    }

    const pendingCode = params.get("desktop_code")?.trim();
    if (pendingCode) {
      const next = sanitizeInternalPath(params.get("next"), DESKTOP_ROUTES.workspace);
      void this.exchangeDesktopCode(pendingCode, next);
    }
  }

  private triggerDomExternalFallback(url: string): void {
    try {
      const a = document.createElement("a");
      a.href = url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.style.display = "none";
      document.body?.appendChild(a);
      a.click();
      a.remove();
    } catch {
      // Ignore DOM fallback errors
    }
  }

  private buildHandoffCheckUrl(): string {
    return `${resolveCurrentAppOrigin()}/api/auth/mobile-handoff?next=${encodeURIComponent(DESKTOP_ROUTES.workspace)}`;
  }

  public async startExternalBrowserSignIn(provider = "google"): Promise<void> {
    const startUrl = buildExternalOAuthStartUrl(provider, DESKTOP_ROUTES.workspace);
    const opened = await desktopRpc.openExternalUrl(startUrl);
    if (!opened) {
      this.triggerDomExternalFallback(startUrl);
    }

    // When the desktop /login card is mounted and the browser opened cleanly, the card's
    // inline 2-step handoff panel already guides the user without a duplicate floating banner.
    const hasInlineLoginGuide = Boolean(document.getElementById("ezhog-desktop-login-ui-host"));
    if (opened && hasInlineLoginGuide) {
      return;
    }

    const providerLabel = formatProviderLabel(provider);
    this.ui.showBanner(
      "oauth-handoff",
      `Finish ${providerLabel} sign-in in 2 steps`,
      opened
        ? `1. Sign in with ${providerLabel} in your browser. 2. Allow "Open EzHog?" or click "Complete App Sign-In".`
        : `Click Re-open Browser to sign in with ${providerLabel}, then click "Complete App Sign-In".`,
      [
        {
          label: "Complete App Sign-In",
          onClick: () => {
            void this.completeBrowserSignInHandoff();
          },
        },
        {
          label: "Re-open Browser",
          onClick: () => {
            void desktopRpc.openExternalUrl(startUrl).then((ok) => {
              if (!ok) this.triggerDomExternalFallback(startUrl);
            });
          },
        },
        {
          label: "Dismiss",
          onClick: () => this.ui.dismissBanner("oauth-handoff"),
        },
      ],
    );
  }

  public async completeBrowserSignInHandoff(): Promise<void> {
    const handoffCheckUrl = this.buildHandoffCheckUrl();
    const opened = await desktopRpc.openExternalUrl(handoffCheckUrl);
    if (!opened) {
      this.triggerDomExternalFallback(handoffCheckUrl);
    }
    this.ui.showToast(
      "Checking browser session…",
      'Allow "Open EzHog?" in your browser to finish signing in.',
    );
  }

  public handleIntegrationOAuthOpened(provider = "google", authUrl?: string): void {
    const providerLabel =
      provider === "azure-ad" ? "Microsoft" : provider.charAt(0).toUpperCase() + provider.slice(1);
    const actions: Array<{ label: string; onClick: () => void }> = [];

    if (authUrl) {
      actions.push({
        label: "Re-open Browser",
        onClick: () => {
          void desktopRpc.openExternalUrl(authUrl).then((ok) => {
            if (!ok) this.triggerDomExternalFallback(authUrl);
          });
        },
      });
      actions.push({
        label: "Copy Link",
        onClick: () => {
          void desktopRpc.copyToClipboard(authUrl);
          this.ui.showToast("Authorization link copied", "Paste it into your browser if needed.");
        },
      });
    }

    actions.push({
      label: "Dismiss",
      onClick: () => this.ui.dismissBanner("oauth-integration"),
    });

    this.ui.showBanner(
      "oauth-integration",
      `Finish connecting ${providerLabel} in your browser`,
      "Approve access in your browser, then return here — EzHog Desktop will sync your connection automatically.",
      actions,
    );
  }

  public async handleDeepLinkUrl(rawUrl: string): Promise<boolean> {
    const parsed = parseDesktopDeepLink(rawUrl);

    if (parsed.kind === "auth-handoff") {
      // Consume queued pending deep link if this came via live event so mount doesn't replay it
      void desktopRpc.takePendingDeepLink();
      this.ui.dismissBanner("oauth-handoff");
      await desktopRpc.focusMainWindow();
      await this.redeemMobileHandoff(parsed.handoff, parsed.next);
      return true;
    }

    if (parsed.kind === "auth-code") {
      void desktopRpc.takePendingDeepLink();
      this.ui.dismissBanner("oauth-handoff");
      await desktopRpc.focusMainWindow();
      await this.exchangeDesktopCode(parsed.code, parsed.next);
      return true;
    }

    return false;
  }

  private async redeemMobileHandoff(handoff: string, nextPath: string): Promise<void> {
    const now = Date.now();
    const recentTs = this.recentHandoffs.get(handoff);
    if (this.activeHandoffToken === handoff || (recentTs && now - recentTs < 10_000)) {
      return;
    }
    this.activeHandoffToken = handoff;
    this.recentHandoffs.set(handoff, now);

    const origin = resolveCurrentAppOrigin();
    const targetPath = sanitizeInternalPath(nextPath, DESKTOP_ROUTES.workspace);
    this.ui.showToast("Signing you in…", "Completing secure browser handoff.");

    try {
      // Clear stale scoped/mutation-intent cookies (both JS-writable and HttpOnly via Rust)
      // and stale cross-tab mutation markers so middleware & backend always switch cleanly
      // to the exact account handed off from the system browser.
      clearClientAuthMutationCookies();
      try {
        window.sessionStorage.removeItem("ezhog_pending_oauth_mutation");
        window.localStorage.removeItem("ezhog_auth_owner_mutation");
      } catch {
        // Ignore storage access errors
      }
      await desktopRpc.clearStaleAuthCookies(origin);
      clearClientAuthMutationCookies();

      const redeemRes = await fetch(
        `${origin}/api/auth/mobile-handoff?handoff=${encodeURIComponent(handoff)}&next=${encodeURIComponent(targetPath)}&format=json`,
        {
          method: "GET",
          credentials: "include",
          cache: "no-store",
        },
      );

      if (redeemRes.status === 401) {
        const msg = "Browser sign-in link expired. Please click Sign in again.";
        this.ui.showToast("Sign-in expired", msg);
        window.dispatchEvent(new CustomEvent("ezhog:oauth-error", { detail: msg }));
        return;
      }

      if (redeemRes.ok) {
        const sessionRes = await fetch(`${origin}/api/auth/check-session/`, {
          method: "GET",
          credentials: "include",
          cache: "no-store",
        }).catch(() => null);

        if (sessionRes?.ok) {
          const sessionData = (await sessionRes.json().catch(() => null)) as {
            user?: { id?: string; email?: string } | null;
          } | null;
          if (sessionData?.user?.id) {
            await desktopRpc.saveSessionMeta({
              userId: sessionData.user.id,
              email: sessionData.user.email,
              updatedAt: new Date().toISOString(),
            });
            window.location.replace(`${origin}${targetPath}`);
            return;
          }
        }
      }

      // Fallback to top-level navigation redemption (with stale cookies already wiped above)
      const redeemUrl = `${origin}/api/auth/mobile-handoff?handoff=${encodeURIComponent(handoff)}&next=${encodeURIComponent(targetPath)}`;
      window.location.replace(redeemUrl);
    } catch {
      const redeemUrl = `${origin}/api/auth/mobile-handoff?handoff=${encodeURIComponent(handoff)}&next=${encodeURIComponent(targetPath)}`;
      window.location.replace(redeemUrl);
    } finally {
      if (this.activeHandoffToken === handoff) {
        this.activeHandoffToken = null;
      }
    }
  }

  private async exchangeDesktopCode(code: string, nextPath: string): Promise<void> {
    this.ui.showToast("Completing sign-in…", "Exchanging single-use desktop authorization code.");
    try {
      // Prefer same-origin Next.js BFF (/api/auth/desktop/exchange) so WebView receives
      // HttpOnly session cookies directly on app.ezhog.com; fall back to api.ezhog.com if needed.
      const sameOrigin =
        typeof window !== "undefined" && window.location.origin.startsWith("http")
          ? window.location.origin
          : EZHOG_APP_ORIGIN;

      let res = await fetch(`${sameOrigin}/api/auth/desktop/exchange`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ code }),
      });

      if (res.status === 404) {
        res = await fetch(`${EZHOG_API_ORIGIN}/api/auth/desktop/exchange`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ code }),
        });
      }

      if (!res.ok) {
        throw new Error(`Exchange failed (${res.status})`);
      }

      const data = (await res.json()) as {
        user?: { id?: string; email?: string };
        handoffUrl?: string;
        next?: string;
      };

      if (data.user) {
        await desktopRpc.saveSessionMeta({
          userId: data.user.id,
          email: data.user.email,
          updatedAt: new Date().toISOString(),
        });
      }

      const targetPath = sanitizeInternalPath(data.next || nextPath, DESKTOP_ROUTES.workspace);
      if (data.handoffUrl && data.handoffUrl.startsWith("/")) {
        window.location.replace(`${sameOrigin}${data.handoffUrl}`);
      } else {
        window.location.replace(`${sameOrigin}${targetPath}`);
      }
    } catch {
      this.ui.showToast(
        "Sign-in code expired",
        "Please try signing in again from your browser.",
      );
    }
  }
}
