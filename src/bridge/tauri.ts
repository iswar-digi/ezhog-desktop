import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { openUrl } from "@tauri-apps/plugin-opener";
import { isDesktopApp } from "../shared/env";
import type {
  DesktopPreferences,
  DesktopRuntimeInfo,
  DesktopSavedFileResult,
  UpdateAvailability,
} from "../shared/types";

export async function safeInvoke<T>(command: string, args?: Record<string, unknown>): Promise<T | null> {
  if (!isDesktopApp()) return null;
  try {
    return await invoke<T>(command, args);
  } catch (err) {
    console.warn(`[EzHog Desktop] Command "${command}" failed:`, err);
    return null;
  }
}

export async function safeListen<T>(
  event: string,
  handler: (payload: T) => void,
): Promise<UnlistenFn> {
  if (!isDesktopApp()) return () => {};
  try {
    return await listen<T>(event, (ev) => handler(ev.payload));
  } catch (err) {
    console.warn(`[EzHog Desktop] Event listen "${event}" failed:`, err);
    return () => {};
  }
}

export const desktopRpc = {
  getRuntimeInfo: () => safeInvoke<DesktopRuntimeInfo>("desktop_get_runtime_info"),
  getPreferences: () => safeInvoke<DesktopPreferences>("desktop_get_preferences"),
  setPreferences: (prefs: Partial<DesktopPreferences>) =>
    safeInvoke<DesktopPreferences>("desktop_set_preferences", { patch: prefs }),
  takePendingDeepLink: () => safeInvoke<string | null>("desktop_take_pending_deep_link"),
  openExternalUrl: async (url: string): Promise<boolean> => {
    const trimmed = url.trim();
    if (!trimmed || !isDesktopApp()) return false;
    try {
      await invoke<void>("desktop_open_external_url", { url: trimmed });
      return true;
    } catch (err) {
      console.warn("[EzHog Desktop] desktop_open_external_url failed, trying opener plugin:", err);
      try {
        await openUrl(trimmed);
        return true;
      } catch (pluginErr) {
        console.warn("[EzHog Desktop] plugin-opener openUrl failed:", pluginErr);
        return false;
      }
    }
  },
  copyToClipboard: (text: string) => safeInvoke<void>("desktop_copy_to_clipboard", { text }),
  sendNotification: (title: string, body: string, targetPath?: string) =>
    safeInvoke<void>("desktop_send_notification", { title, body, targetPath: targetPath ?? null }),
  focusMainWindow: () => safeInvoke<void>("desktop_focus_window"),
  saveExportedFile: (
    suggestedFileName: string,
    bytesBase64: string,
    extension?: string,
  ) =>
    safeInvoke<DesktopSavedFileResult>("desktop_save_exported_file", {
      suggestedFileName,
      bytesBase64,
      extension: extension ?? null,
    }),
  revealFile: (path: string) => safeInvoke<void>("desktop_reveal_file", { path }),
  openFile: (path: string) => safeInvoke<void>("desktop_open_file", { path }),
  syncLatestForm: (shareUrl: string | null, title: string | null, formId: string | null) =>
    safeInvoke<void>("desktop_sync_latest_form", { shareUrl, title, formId }),
  getSnapshotMap: () => safeInvoke<Record<string, number>>("desktop_get_response_snapshot"),
  saveSnapshotMap: (snapshot: Record<string, number>) =>
    safeInvoke<void>("desktop_save_response_snapshot", { snapshot }),
  saveSessionMeta: (meta: { email?: string; userId?: string; updatedAt: string } | null) =>
    safeInvoke<void>("desktop_save_session_meta", { meta }),
  clearStaleAuthCookies: (origin?: string) =>
    safeInvoke<number>("desktop_clear_auth_cookies", { origin: origin ?? null }),
  checkForUpdate: () => safeInvoke<UpdateAvailability | null>("desktop_check_update"),
  installUpdate: () => safeInvoke<void>("desktop_install_update"),
};
