import { EZHOG_APP_ORIGIN, isMacOS } from "../shared/env";
import { classifyUrl, extractActiveItemIdFromPath } from "../shared/routing";
import type { DesktopFormSummary } from "../shared/types";
import {
  fetchFormById,
  fetchFormCsvExport,
  fetchFormJsonExport,
  fetchWorkspaceForms,
} from "./api";
import { desktopRpc } from "./tauri";
import type { DesktopOverlayUI } from "./ui";

function uint8ToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    parts.push(String.fromCharCode(...bytes.subarray(i, i + chunkSize)));
  }
  return btoa(parts.join(""));
}

function guessExtension(fileName: string, mimeType = ""): string | undefined {
  const dot = fileName.lastIndexOf(".");
  if (dot > 0 && dot < fileName.length - 1) {
    return fileName.slice(dot + 1).toLowerCase();
  }
  if (mimeType.includes("csv")) return "csv";
  if (mimeType.includes("json")) return "json";
  if (mimeType.includes("pdf")) return "pdf";
  if (mimeType.includes("spreadsheetml") || mimeType.includes("excel")) return "xlsx";
  if (mimeType.includes("png")) return "png";
  if (mimeType.includes("svg")) return "svg";
  if (mimeType.includes("sql")) return "sql";
  return undefined;
}

export class DesktopExportsAndLinksController {
  private ui: DesktopOverlayUI;

  constructor(ui: DesktopOverlayUI) {
    this.ui = ui;
  }

  public install(): void {
    this.patchAnchorDownload();
    this.installExternalLinkInterceptor();
    this.installWindowOpenInterceptor();
  }

  public notifyFileSaved(path: string, fileName?: string): void {
    const revealLabel = isMacOS() ? "Reveal in Finder" : "Show in Explorer";
    const displayName = fileName || path.split(/[\\/]/).pop() || "Exported file";
    this.ui.showToast(
      `Saved ${displayName}`,
      path,
      [
        {
          label: "Open File",
          onClick: () => void desktopRpc.openFile(path),
        },
        {
          label: revealLabel,
          onClick: () => void desktopRpc.revealFile(path),
        },
      ],
      10_000,
    );
  }

  public async saveBytesNatively(
    suggestedFileName: string,
    bytes: Uint8Array,
    mimeType = "",
  ): Promise<void> {
    const ext = guessExtension(suggestedFileName, mimeType);
    const b64 = uint8ToBase64(bytes);
    const res = await desktopRpc.saveExportedFile(suggestedFileName, b64, ext);
    if (res?.saved && res.path) {
      this.notifyFileSaved(res.path, res.fileName || suggestedFileName);
    }
  }

  public async promptAndExportActiveForm(preferredFormId?: string): Promise<void> {
    const activeId = preferredFormId || extractActiveItemIdFromPath(window.location.pathname);
    if (activeId) {
      const form = await fetchFormById(activeId);
      if (form) {
        this.ui.openExportPicker(form.title, (format) => {
          void this.runExport(form.id, form.title, format);
        });
        return;
      }
    }

    let forms: DesktopFormSummary[] = [];
    try {
      forms = await fetchWorkspaceForms({ limit: 50 });
    } catch {
      forms = [];
    }

    if (forms.length === 0) {
      this.ui.showToast(
        "No form found to export",
        "Create a form or sign in to your workspace to export responses.",
      );
      return;
    }

    if (forms.length === 1) {
      const onlyForm = forms[0];
      this.ui.openExportPicker(onlyForm.title, (format) => {
        void this.runExport(onlyForm.id, onlyForm.title, format);
      });
      return;
    }

    const showSelector = () => {
      this.ui.openExportFormSelector(forms, (chosen) => {
        this.ui.openExportPicker(
          chosen.title,
          (format) => {
            void this.runExport(chosen.id, chosen.title, format);
          },
          showSelector,
        );
      });
    };

    showSelector();
  }

  private async runExport(itemId: string, title: string, format: "csv" | "json"): Promise<void> {
    this.ui.showToast(`Preparing ${format.toUpperCase()} export…`, title, [], 2500);
    try {
      const result =
        format === "csv"
          ? await fetchFormCsvExport(itemId)
          : await fetchFormJsonExport(itemId);
      await this.saveBytesNatively(result.fileName, result.bytes, format === "csv" ? "text/csv" : "application/json");
    } catch (err) {
      this.ui.showToast(
        "Export failed",
        err instanceof Error ? err.message : "Could not export form responses.",
      );
    }
  }

  private async interceptDownloadAnchor(anchor: HTMLAnchorElement): Promise<boolean> {
    const href = anchor.getAttribute("href") || anchor.href;
    if (!href) return false;

    const downloadAttr = anchor.getAttribute("download");
    const isBlobOrData = href.startsWith("blob:") || href.startsWith("data:");
    if (downloadAttr === null && !isBlobOrData) return false;

    try {
      const res = await fetch(href, { credentials: "include" });
      if (!res.ok) return false;
      const blob = await res.blob();
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const suggestedName =
        (downloadAttr && downloadAttr.trim()) ||
        `ezhog-export.${guessExtension("", blob.type) || "bin"}`;
      await this.saveBytesNatively(suggestedName, bytes, blob.type);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Intercepts programmatic `<a download href="blob:...">link.click()` calls used by
   * CSV, XLSX, JSON, PDF, MySQL SQL, and QR code downloads throughout EzHog.
   */
  private patchAnchorDownload(): void {
    const originalClick = HTMLAnchorElement.prototype.click;
    const self = this;

    HTMLAnchorElement.prototype.click = function patchedAnchorClick(this: HTMLAnchorElement) {
      const hasDownload = this.hasAttribute("download");
      const href = this.getAttribute("href") || this.href || "";
      if (hasDownload && (href.startsWith("blob:") || href.startsWith("data:") || href.includes("/export"))) {
        void self.interceptDownloadAnchor(this).then((handled) => {
          if (!handled) {
            originalClick.call(this);
          }
        });
        return;
      }
      return originalClick.call(this);
    };
  }

  /**
   * Intercepts clicks on external links, legal links, and public `/play/` preview links
   * so they always open cleanly in the user's default OS browser instead of hijacking the app.
   */
  private installExternalLinkInterceptor(): void {
    document.addEventListener(
      "click",
      (event) => {
        if (event.defaultPrevented) return;
        const target = event.target as HTMLElement | null;
        const anchor = target?.closest("a[href]") as HTMLAnchorElement | null;
        if (!anchor) return;

        const href = anchor.getAttribute("href") || "";
        if (!href || href.startsWith("#") || href.startsWith("javascript:")) return;

        // Native file download link clicked directly by user
        if (anchor.hasAttribute("download")) {
          event.preventDefault();
          void this.interceptDownloadAnchor(anchor);
          return;
        }

        const absoluteHref = anchor.href || href;
        const origin = window.location.origin.startsWith("http")
          ? window.location.origin
          : EZHOG_APP_ORIGIN;
        const classification = classifyUrl(absoluteHref, origin);

        if (
          classification === "external-browser" ||
          classification === "stripe-external" ||
          anchor.target === "_blank"
        ) {
          // Allow in-app routes opened with target="_blank" to stay in-app ONLY if truly in-app
          if (classification === "in-app" && anchor.target === "_blank") {
            return;
          }
          event.preventDefault();
          event.stopPropagation();
          void desktopRpc.openExternalUrl(absoluteHref);
        }
      },
      true,
    );
  }

  /**
   * Intercepts programmatic `window.open(...)` calls (such as `GoogleFormsImportModal`'s
   * `window.open("about:blank", "ezhog-google-forms-oauth", ...)` and file download popups)
   * so the desktop WebView never navigates the main window to `about:blank`, while forwarding
   * the resulting OAuth/checkout/download URL straight to the user's system browser.
   */
  private installWindowOpenInterceptor(): void {
    if ((window as unknown as Record<string, unknown>).__ezhogWindowOpenPatched) return;
    (window as unknown as Record<string, unknown>).__ezhogWindowOpenPatched = true;

    const nativeOpen = window.open.bind(window);
    const origin = window.location.origin.startsWith("http")
      ? window.location.origin
      : EZHOG_APP_ORIGIN;

    const dispatchPopupDestination = (rawTarget: string, allowInAppRedirect = true) => {
      const resolved = (() => {
        try {
          return new URL(rawTarget, origin).toString();
        } catch {
          return rawTarget;
        }
      })();
      if (!resolved || resolved === "about:blank" || resolved.startsWith("javascript:")) {
        return;
      }

      const kind = classifyUrl(resolved, origin);
      if (kind === "in-app" && allowInAppRedirect) {
        window.location.assign(resolved);
        return;
      }

      void desktopRpc.openExternalUrl(resolved);
    };

    window.open = ((rawUrl?: string | URL, target?: string, features?: string): Window | null => {
      const urlStr = typeof rawUrl === "string" ? rawUrl : rawUrl ? rawUrl.toString() : "";
      const trimmed = urlStr.trim();

      if (!trimmed || trimmed === "about:blank") {
        let isClosed = false;
        let currentHref = "about:blank";

        const virtualLocation = {
          replace(nextUrl: string) {
            currentHref = String(nextUrl);
            dispatchPopupDestination(currentHref, false);
          },
          assign(nextUrl: string) {
            currentHref = String(nextUrl);
            dispatchPopupDestination(currentHref, false);
          },
          get href() {
            return currentHref;
          },
          set href(nextUrl: string) {
            currentHref = String(nextUrl);
            dispatchPopupDestination(currentHref, false);
          },
          toString() {
            return currentHref;
          },
        };

        const virtualPopup = {
          get closed() {
            return isClosed;
          },
          opener: null as Window | null,
          name: target || "",
          location: virtualLocation,
          focus() {},
          blur() {},
          close() {
            isClosed = true;
          },
          postMessage() {},
        };

        return virtualPopup as unknown as Window;
      }

      const resolved = (() => {
        try {
          return new URL(trimmed, origin).toString();
        } catch {
          return trimmed;
        }
      })();
      const kind = classifyUrl(resolved, origin);
      if (kind !== "in-app") {
        void desktopRpc.openExternalUrl(resolved);
        return {
          closed: true,
          focus() {},
          blur() {},
          close() {},
        } as unknown as Window;
      }

      return nativeOpen(resolved, target, features);
    }) as typeof window.open;
  }
}
