import { diffResponseCounts } from "../shared/notifications";
import { buildFormResponsesPath } from "../shared/routing";
import type { DesktopFormSummary, DesktopPreferences } from "../shared/types";
import { checkSessionIdentity, fetchWorkspaceForms } from "./api";
import { desktopRpc } from "./tauri";
import type { DesktopOverlayUI } from "./ui";

const ACTIVE_POLL_MS = 30_000;
const BACKGROUND_POLL_MS = 60_000;

export class DesktopNotificationPoller {
  private ui: DesktopOverlayUI;
  private getPreferences: () => DesktopPreferences;
  private onNavigate: (path: string) => void;
  private timer: number | null = null;
  private snapshot: Record<string, number> = {};
  private snapshotLoaded = false;
  private lastNotifiedPath: string | null = null;
  private cachedForms: DesktopFormSummary[] = [];

  constructor(
    ui: DesktopOverlayUI,
    getPreferences: () => DesktopPreferences,
    onNavigate: (path: string) => void,
  ) {
    this.ui = ui;
    this.getPreferences = getPreferences;
    this.onNavigate = onNavigate;
  }

  public start(): void {
    if (this.timer !== null) return;
    // Slight startup delay so initial workspace load stays snappy
    this.scheduleNext(4_000);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) {
        this.scheduleNext(3_000);
      }
    });
  }

  public stop(): void {
    if (this.timer !== null) {
      window.clearTimeout(this.timer);
      this.timer = null;
    }
  }

  public getCachedForms(): DesktopFormSummary[] {
    return this.cachedForms;
  }

  public getLastNotifiedPath(): string | null {
    return this.lastNotifiedPath;
  }

  private scheduleNext(delayMs?: number): void {
    if (this.timer !== null) {
      window.clearTimeout(this.timer);
    }
    const baseDelay =
      delayMs ?? (document.hidden ? BACKGROUND_POLL_MS : ACTIVE_POLL_MS);
    // Add +/- 10% jitter to avoid thundering-herd polling across desktop users
    const jitter = Math.round(baseDelay * (0.9 + Math.random() * 0.2));
    this.timer = window.setTimeout(() => {
      void this.tick();
    }, jitter);
  }

  private async tick(): Promise<void> {
    try {
      const identity = await checkSessionIdentity();
      if (!identity.authenticated) {
        await desktopRpc.syncLatestForm(null, null, null);
        this.scheduleNext();
        return;
      }

      if (identity.email || identity.userId) {
        await desktopRpc.saveSessionMeta({
          userId: identity.userId,
          email: identity.email,
          updatedAt: new Date().toISOString(),
        });
      }

      const forms = await fetchWorkspaceForms({ limit: 50 });
      this.cachedForms = forms;

      // Keep Rust system tray in sync with latest published form share link
      const latestPublished =
        forms.find((f) => f.status.toLowerCase() === "published") || forms[0] || null;
      await desktopRpc.syncLatestForm(
        latestPublished?.shareUrl ?? null,
        latestPublished?.title ?? null,
        latestPublished?.id ?? null,
      );

      if (!this.snapshotLoaded) {
        const persisted = await desktopRpc.getSnapshotMap();
        if (persisted) {
          this.snapshot = persisted;
        }
        this.snapshotLoaded = true;
      }

      const diff = diffResponseCounts(this.snapshot, forms);
      this.snapshot = diff.nextSnapshot;
      await desktopRpc.saveSnapshotMap(this.snapshot);

      const prefs = this.getPreferences();
      const canNotify = prefs.notificationsEnabled && !prefs.notificationsPaused;
      if (!diff.seededInitial && canNotify && diff.alerts.length > 0) {
        for (const alert of diff.alerts.slice(0, 3)) {
          const path = buildFormResponsesPath(alert.formId);
          this.lastNotifiedPath = path;
          const title = `New response on ${alert.title}`;
          const body =
            alert.delta === 1
              ? `1 new submission received (${alert.newTotal} total). Click to view responses.`
              : `${alert.delta} new submissions received (${alert.newTotal} total). Click to view responses.`;

          await desktopRpc.sendNotification(title, body, path);

          // If the window is currently visible, also show an actionable in-app toast
          if (!document.hidden) {
            this.ui.showToast(title, body, [
              {
                label: "View Responses",
                onClick: () => this.onNavigate(path),
              },
            ]);
          }
        }
      }
    } catch {
      // Quietly retry on next cycle (e.g., temporary offline state)
    } finally {
      this.scheduleNext();
    }
  }
}
