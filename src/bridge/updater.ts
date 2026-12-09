import type { DesktopRuntimeInfo } from "../shared/types";
import { desktopRpc } from "./tauri";
import type { DesktopOverlayUI } from "./ui";

const INITIAL_UPDATE_CHECK_DELAY_MS = 5_000;

export class DesktopUpdaterController {
  private ui: DesktopOverlayUI;
  private getRuntimeInfo: () => DesktopRuntimeInfo | null;
  private checking = false;

  constructor(ui: DesktopOverlayUI, getRuntimeInfo: () => DesktopRuntimeInfo | null) {
    this.ui = ui;
    this.getRuntimeInfo = getRuntimeInfo;
  }

  public scheduleSilentLaunchCheck(): void {
    window.setTimeout(() => {
      const info = this.getRuntimeInfo();
      if (info && !info.updaterEnabled) return;
      void this.check({ silent: true });
    }, INITIAL_UPDATE_CHECK_DELAY_MS);
  }

  public async check(options: { silent?: boolean } = {}): Promise<void> {
    const info = this.getRuntimeInfo();
    if (info && !info.updaterEnabled) {
      if (!options.silent) {
        this.ui.showToast(
          "Managed by Microsoft Store",
          "Updates for this build are delivered automatically through the Microsoft Store.",
        );
      }
      return;
    }

    if (this.checking) return;
    this.checking = true;

    try {
      const available = await desktopRpc.checkForUpdate();
      if (available) {
        this.ui.showUpdateBanner(available, async () => {
          await desktopRpc.installUpdate();
        });
      } else if (!options.silent) {
        const versionStr = info?.version ? `v${info.version}` : "the latest version";
        this.ui.showToast("EzHog is up to date", `You are running ${versionStr}.`);
      }
    } catch {
      if (!options.silent) {
        this.ui.showToast(
          "Update check unavailable",
          "Could not reach the release server right now. Try again later.",
        );
      }
    } finally {
      this.checking = false;
    }
  }
}
