import { DESKTOP_ROUTES, isDesktopApp, isMacOS } from "../shared/env";
import { extractActiveItemIdFromPath, isAuthRoutePath, parseDesktopDeepLink } from "../shared/routing";
import {
  DEFAULT_DESKTOP_PREFERENCES,
  type DesktopFormSummary,
  type DesktopPreferences,
  type DesktopRuntimeInfo,
} from "../shared/types";
import { fetchFormById, fetchLatestShareableForm, fetchWorkspaceForms } from "./api";
import { DesktopBillingController } from "./billing";
import {
  installDesktopChromeCleanup,
  interceptActiveFormLimitToasts,
  setActiveLimitReachedHandler,
  syncDesktopChromeCleanup,
} from "./chrome";
import { DesktopExportsAndLinksController } from "./exports";
import { DesktopCommonHeaderController } from "./header";
import { DesktopLoginUiController } from "./loginUi";
import { DesktopNotificationPoller } from "./notifications";
import { DesktopOAuthController } from "./oauth";
import { DesktopPlanCardController } from "./planCard";
import { desktopRpc, safeListen } from "./tauri";
import { DesktopOverlayUI } from "./ui";
import { DesktopUpdaterController } from "./updater";

declare global {
  interface Window {
    isDesktopApp?: () => boolean;
    __EZHOG_DESKTOP__?: {
      version: () => string;
      isDesktopApp: () => boolean;
      openCommandPalette: () => void;
      openSettings: () => void;
      copyActiveFormShareLink: () => Promise<void>;
      exportActiveFormResponses: () => Promise<void>;
      checkForUpdates: () => Promise<void>;
      startBrowserOAuth: (provider?: string) => Promise<void>;
      openExternalUrl: (url: string) => Promise<boolean>;
    };
  }
}

const GUARD_KEY = "__ezhogDesktopBridgeBootstrapped";

function navigateInApp(path: string): void {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  if (window.location.pathname === normalized) return;
  window.location.assign(`${window.location.origin}${normalized}`);
}

async function bootstrapDesktopBridge(): Promise<void> {
  if (!isDesktopApp()) return;
  if ((window as unknown as Record<string, unknown>)[GUARD_KEY]) return;
  (window as unknown as Record<string, unknown>)[GUARD_KEY] = true;

  // Only inject desktop overlays on EzHog web origins (not the local splash screen index.html)
  const isRemoteWebPage =
    window.location.protocol === "https:" ||
    (window.location.protocol === "http:" &&
      window.location.hostname !== "tauri.localhost" &&
      window.location.port !== "1420");

  window.isDesktopApp = isDesktopApp;
  if (!isRemoteWebPage) return;

  installDesktopChromeCleanup();

  let runtimeInfo: DesktopRuntimeInfo | null = null;
  let preferences: DesktopPreferences = { ...DEFAULT_DESKTOP_PREFERENCES };

  const ui = new DesktopOverlayUI();
  setActiveLimitReachedHandler((info) => {
    ui.openActiveLimitModal({
      activeLimit: info.limit,
      planLabel: info.plan,
      onUpgrade: () => navigateInApp(DESKTOP_ROUTES.pricing),
    });
  });
  const planCard = new DesktopPlanCardController(navigateInApp);
  const oauth = new DesktopOAuthController(ui);
  const billing = new DesktopBillingController(ui, () => void planCard.refresh());
  const exportsCtrl = new DesktopExportsAndLinksController(ui);
  const updater = new DesktopUpdaterController(ui, () => runtimeInfo);
  const notifications = new DesktopNotificationPoller(ui, () => preferences, navigateInApp);
  const loginUi = new DesktopLoginUiController(oauth);

  const copyFormShareLink = async (explicitForm?: DesktopFormSummary): Promise<void> => {
    let form = explicitForm ?? null;
    if (!form) {
      const activeId = extractActiveItemIdFromPath(window.location.pathname);
      if (activeId) {
        form = await fetchFormById(activeId);
      }
    }
    if (!form) {
      form = await fetchLatestShareableForm();
    }
    if (!form) {
      ui.showToast("No form share link found", "Create or publish a form first to copy its link.");
      return;
    }

    await desktopRpc.copyToClipboard(form.shareUrl);
    await desktopRpc.syncLatestForm(form.shareUrl, form.title, form.id);
    ui.showToast("Share link copied", `${form.title} — ${form.shareUrl}`);
  };

  const openCommandPalette = () => {
    ui.openCommandPalette({
      searchForms: async (query) => {
        try {
          return await fetchWorkspaceForms({ search: query, limit: 20 });
        } catch {
          return notifications.getCachedForms();
        }
      },
      onNavigate: navigateInApp,
      onCopyShareLink: (form) => void copyFormShareLink(form),
      onExportForm: (form) => void exportsCtrl.promptAndExportActiveForm(form?.id),
      onOpenSettings: openSettingsModal,
      onCheckUpdates: () => void updater.check({ silent: false }),
    });
  };

  const openSettingsModal = () => {
    ui.openSettingsModal({
      getPreferences: () => preferences,
      getRuntimeInfo: () => runtimeInfo,
      onUpdatePreferences: async (patch) => {
        const updated = await desktopRpc.setPreferences(patch);
        if (updated) {
          preferences = updated;
        } else {
          preferences = { ...preferences, ...patch };
        }
      },
      onNavigate: navigateInApp,
      onOpenExternal: (url) => void desktopRpc.openExternalUrl(url),
      onCheckUpdates: () => void updater.check({ silent: false }),
    });
  };

  const commonHeader = new DesktopCommonHeaderController({
    onOpenSettings: openSettingsModal,
    onOpenPalette: openCommandPalette,
    onNavigate: navigateInApp,
  });

  const handleDeepLink = async (rawUrl: string) => {
    if (await oauth.handleDeepLinkUrl(rawUrl)) return;

    const parsed = parseDesktopDeepLink(rawUrl);
    if (parsed.kind === "billing-refresh") {
      await billing.handleBillingRefreshDeepLink();
      return;
    }
    if (parsed.kind === "form-responses") {
      await desktopRpc.focusMainWindow();
      navigateInApp(`/item/${encodeURIComponent(parsed.formId)}/results/responses`);
      return;
    }
    if (parsed.kind === "navigate") {
      await desktopRpc.focusMainWindow();
      navigateInApp(parsed.path);
    }
  };

  // Expose public bridge helpers for web UI components
  window.__EZHOG_DESKTOP__ = {
    version: () => runtimeInfo?.version || "1.0.0",
    isDesktopApp,
    openCommandPalette,
    openSettings: openSettingsModal,
    copyActiveFormShareLink: () => copyFormShareLink(),
    exportActiveFormResponses: () => exportsCtrl.promptAndExportActiveForm(),
    checkForUpdates: () => updater.check({ silent: false }),
    startBrowserOAuth: (provider = "google") => oauth.startExternalBrowserSignIn(provider),
    openExternalUrl: (url: string) => desktopRpc.openExternalUrl(url),
  };

  // Keyboard shortcuts matching macOS & Windows native conventions
  window.addEventListener(
    "keydown",
    (event) => {
      const primary = isMacOS() ? event.metaKey : event.ctrlKey;
      if (!primary || event.altKey) return;

      const key = event.key.toLowerCase();

      if (key === "k" && !event.shiftKey) {
        event.preventDefault();
        openCommandPalette();
        return;
      }
      if (key === "n" && !event.shiftKey) {
        event.preventDefault();
        navigateInApp(DESKTOP_ROUTES.create);
        return;
      }
      if (key === "c" && event.shiftKey) {
        event.preventDefault();
        void copyFormShareLink();
        return;
      }
      if (key === "e" && event.shiftKey) {
        event.preventDefault();
        void exportsCtrl.promptAndExportActiveForm();
        return;
      }
      if (key === "," && !event.shiftKey) {
        event.preventDefault();
        openSettingsModal();
      }
    },
    true,
  );

  // Hydrate runtime info & persisted preferences from Rust
  const [info, prefs] = await Promise.all([
    desktopRpc.getRuntimeInfo(),
    desktopRpc.getPreferences(),
  ]);
  if (info) runtimeInfo = info;
  if (prefs) preferences = prefs;

  oauth.install();
  billing.install();
  exportsCtrl.install();
  notifications.start();
  updater.scheduleSilentLaunchCheck();
  loginUi.sync();
  planCard.sync();
  void commonHeader.install();

  // Re-sync desktop login screen, common header, and cookie cleanup across Next.js SPA navigations
  let lastPath = window.location.pathname;
  const BOUNDARY_RELOAD_KEY = "ezd_auth_boundary_reload_ts";
  const onRoutePossiblyChanged = () => {
    const currentPath = window.location.pathname;
    if (currentPath !== lastPath) {
      const crossedAuthCssBoundary = isAuthRoutePath(lastPath) !== isAuthRoutePath(currentPath);
      lastPath = currentPath;
      if (crossedAuthCssBoundary) {
        try {
          const lastReload = Number(sessionStorage.getItem(BOUNDARY_RELOAD_KEY) || "0");
          if (Date.now() - lastReload > 5000) {
            sessionStorage.setItem(BOUNDARY_RELOAD_KEY, String(Date.now()));
            window.location.replace(window.location.href);
            return;
          }
        } catch {
          window.location.replace(window.location.href);
          return;
        }
      }
      void commonHeader.install();
    }
    syncDesktopChromeCleanup();
    loginUi.sync();
    planCard.sync();
    commonHeader.sync();
  };
  const origPushState = history.pushState.bind(history);
  history.pushState = function patchedPushState(...args) {
    const out = origPushState(...args);
    window.setTimeout(onRoutePossiblyChanged, 40);
    return out;
  };
  const origReplaceState = history.replaceState.bind(history);
  history.replaceState = function patchedReplaceState(...args) {
    const out = origReplaceState(...args);
    window.setTimeout(onRoutePossiblyChanged, 40);
    return out;
  };
  window.addEventListener("popstate", () => window.setTimeout(onRoutePossiblyChanged, 40));
  let domSyncQueued = false;
  const domSyncObserver = new MutationObserver(() => {
    interceptActiveFormLimitToasts();
    if (domSyncQueued) return;
    domSyncQueued = true;
    window.setTimeout(() => {
      domSyncQueued = false;
      syncDesktopChromeCleanup();
      planCard.sync();
    }, 80);
  });
  domSyncObserver.observe(document.body || document.documentElement, {
    childList: true,
    subtree: true,
  });

  // Check if a deep link arrived before this page finished mounting
  const pendingDeepLink = await desktopRpc.takePendingDeepLink();
  if (pendingDeepLink) {
    void handleDeepLink(pendingDeepLink);
  }

  // Subscribe to native Rust menu / tray / navigation / download / deep-link events
  await Promise.all([
    safeListen<string>("desktop://deep-link", (url) => void handleDeepLink(url)),
    safeListen<string>("desktop://navigate", (path) => navigateInApp(path)),
    safeListen<string>("desktop://external-billing-opened", (url) =>
      billing.onExternalBillingOpened(url),
    ),
    safeListen<{ provider: string; url?: string; mode?: string }>(
      "desktop://external-oauth-opened",
      ({ provider, url, mode }) => {
        if (mode === "integration") {
          oauth.handleIntegrationOAuthOpened(provider || "google", url);
        } else {
          void oauth.startExternalBrowserSignIn(provider || "google");
        }
      },
    ),
    safeListen<{ path: string; fileName?: string }>("desktop://download-finished", (payload) => {
      if (payload?.path) {
        exportsCtrl.notifyFileSaved(payload.path, payload.fileName);
      }
    }),
    safeListen<DesktopPreferences>("desktop://preferences-changed", (nextPrefs) => {
      preferences = nextPrefs;
    }),
    safeListen<{ action: string }>("desktop://command", ({ action }) => {
      switch (action) {
        case "new-form":
          navigateInApp(DESKTOP_ROUTES.create);
          break;
        case "open-dashboard":
          navigateInApp(DESKTOP_ROUTES.workspace);
          break;
        case "quick-search":
          openCommandPalette();
          break;
        case "copy-share-link":
          void copyFormShareLink();
          break;
        case "export-responses":
          void exportsCtrl.promptAndExportActiveForm();
          break;
        case "open-settings":
          openSettingsModal();
          break;
        case "check-updates":
          void updater.check({ silent: false });
          break;
        case "open-last-notification": {
          const target = notifications.getLastNotifiedPath() || DESKTOP_ROUTES.workspace;
          navigateInApp(target);
          break;
        }
        default:
          break;
      }
    }),
  ]);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => void bootstrapDesktopBridge(), { once: true });
} else {
  void bootstrapDesktopBridge();
}
