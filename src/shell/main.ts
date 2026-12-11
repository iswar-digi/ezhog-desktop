import "./styles.css";
import { invoke } from "@tauri-apps/api/core";
import { DESKTOP_ROUTES, EZHOG_APP_ORIGIN, isDesktopApp } from "../shared/env";
import { parseDesktopDeepLink } from "../shared/routing";
import type { DesktopRuntimeInfo } from "../shared/types";

const loadingBlock = document.getElementById("status-loading");
const offlineBlock = document.getElementById("status-offline");
const loadingText = document.getElementById("loading-text");
const offlineDetail = document.getElementById("offline-detail");
const versionBadge = document.getElementById("version-badge");
const retryBtn = document.getElementById("retry-btn");
const openWebBtn = document.getElementById("open-web-btn");

let targetOrigin = EZHOG_APP_ORIGIN;

function showLoading(message: string) {
  if (loadingText) loadingText.textContent = message;
  loadingBlock?.classList.remove("hidden");
  offlineBlock?.classList.add("hidden");
}

function showOffline(reason: string) {
  if (offlineDetail) offlineDetail.textContent = reason;
  loadingBlock?.classList.add("hidden");
  offlineBlock?.classList.remove("hidden");
}

async function resolveInitialTargetUrl(): Promise<string> {
  // Desktop always starts from /login?next=/workspace:
  // - If unauthenticated, user sees the EzHog Login screen immediately.
  // - If already authenticated, LoginPage automatically forwards into /workspace.
  let startPath = `${DESKTOP_ROUTES.login}?next=${encodeURIComponent(DESKTOP_ROUTES.workspace)}`;

  if (isDesktopApp()) {
    try {
      const info = await invoke<DesktopRuntimeInfo>("desktop_get_runtime_info");
      if (info?.appOrigin) {
        targetOrigin = info.appOrigin.replace(/\/+$/, "");
      }
      if (versionBadge && info?.version) {
        versionBadge.textContent = `v${info.version}`;
      }
    } catch {
      // Fall back to default origin
    }

    try {
      const pendingDeepLink = await invoke<string | null>("desktop_take_pending_deep_link");
      if (pendingDeepLink) {
        const parsed = parseDesktopDeepLink(pendingDeepLink);
        if (parsed.kind === "auth-handoff") {
          return `${targetOrigin}${DESKTOP_ROUTES.login}?desktop_handoff=${encodeURIComponent(parsed.handoff)}&next=${encodeURIComponent(parsed.next)}`;
        }
        if (parsed.kind === "form-responses") {
          startPath = `/item/${encodeURIComponent(parsed.formId)}/results/responses`;
        } else if (parsed.kind === "navigate") {
          startPath = parsed.path;
        } else if (parsed.kind === "auth-code") {
          // Preserve code in query so bridge on app.ezhog.com exchanges it seamlessly
          return `${targetOrigin}${DESKTOP_ROUTES.login}?desktop_code=${encodeURIComponent(parsed.code)}&next=${encodeURIComponent(parsed.next)}`;
        }
      }
    } catch {
      // No pending deep link
    }
  }

  return `${targetOrigin}${startPath}`;
}

async function probeConnectivity(url: string): Promise<boolean> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 7000);
  try {
    await fetch(url, {
      method: "HEAD",
      mode: "no-cors",
      cache: "no-store",
      signal: controller.signal,
    });
    return true;
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}

async function boot() {
  showLoading("Connecting to your EzHog workspace…");
  const destination = await resolveInitialTargetUrl();

  const reachable = await probeConnectivity(targetOrigin);
  if (!reachable) {
    showOffline(
      `Could not connect to ${targetOrigin}. Please check your internet connection or firewall settings.`,
    );
    return;
  }

  showLoading("Opening EzHog Dashboard…");
  window.location.replace(destination);
}

retryBtn?.addEventListener("click", () => {
  void boot();
});

openWebBtn?.addEventListener("click", () => {
  const fallbackUrl = `${targetOrigin}${DESKTOP_ROUTES.workspace}`;
  if (isDesktopApp()) {
    void invoke("desktop_open_external_url", { url: fallbackUrl });
  } else {
    window.open(fallbackUrl, "_blank", "noopener,noreferrer");
  }
});

void boot();
