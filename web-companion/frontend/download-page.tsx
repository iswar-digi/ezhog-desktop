"use client";

import { useEffect, useState } from "react";

/**
 * Drop-in Next.js / React Download Page for `https://www.ezhog.com/download`.
 *
 * Auto-detects the visitor's OS & CPU architecture (Windows x64, macOS Apple Silicon M1-M4,
 * macOS Intel) and pulls the latest signed release assets from GitHub Releases (or R2/S3).
 *
 * Replace `GITHUB_REPO` and `MICROSOFT_STORE_URL` with your published repo and Partner Center URL.
 */

const GITHUB_REPO = "iswar-digi/ezhog-desktop";
const MICROSOFT_STORE_URL = "https://apps.microsoft.com/detail/YOUR_MS_STORE_APP_ID";

type DetectedPlatform = "windows" | "macos-arm64" | "macos-x64" | "unknown";

interface ReleaseAssets {
  version: string;
  windowsSetupUrl?: string;
  macosArm64DmgUrl?: string;
  macosX64DmgUrl?: string;
}

async function detectVisitorPlatform(): Promise<DetectedPlatform> {
  if (typeof navigator === "undefined") return "unknown";
  const ua = navigator.userAgent || "";
  if (/Windows/i.test(ua)) return "windows";

  if (/Macintosh|Mac OS X/i.test(ua)) {
    // Use User-Agent Client Hints when available to distinguish Apple Silicon vs Intel
    const uaData = (navigator as Navigator & {
      userAgentData?: { getHighEntropyValues?: (hints: string[]) => Promise<{ architecture?: string }> };
    }).userAgentData;
    if (uaData?.getHighEntropyValues) {
      try {
        const hints = await uaData.getHighEntropyValues(["architecture"]);
        if (hints.architecture?.toLowerCase() === "arm") return "macos-arm64";
        if (hints.architecture?.toLowerCase() === "x86") return "macos-x64";
      } catch {
        // Fallback below
      }
    }
    // WebGL renderer heuristic for Safari/Firefox on Apple Silicon Macs
    try {
      const canvas = document.createElement("canvas");
      const gl = canvas.getContext("webgl");
      const debugInfo = gl?.getExtension("WEBGL_debug_renderer_info");
      const renderer = debugInfo ? String(gl?.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || "") : "";
      if (/Apple M\d|Apple GPU/i.test(renderer)) return "macos-arm64";
      if (/Intel|AMD|Radeon/i.test(renderer)) return "macos-x64";
    } catch {
      // Default modern Macs to Apple Silicon while showing Intel option clearly below
    }
    return "macos-arm64";
  }

  return "unknown";
}

export default function EzHogDownloadPage() {
  const [platform, setPlatform] = useState<DetectedPlatform>("unknown");
  const [release, setRelease] = useState<ReleaseAssets>({ version: "Latest" });

  useEffect(() => {
    void detectVisitorPlatform().then(setPlatform);

    fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { tag_name?: string; assets?: Array<{ name: string; browser_download_url: string }> } | null) => {
        if (!data?.assets) return;
        const assets = data.assets;
        const windowsSetup = assets.find(
          (a) => a.name.endsWith("-setup.exe") && !a.name.includes("microsoft-store"),
        );
        const macArm = assets.find((a) => a.name.endsWith(".dmg") && a.name.includes("aarch64"));
        const macIntel = assets.find((a) => a.name.endsWith(".dmg") && a.name.includes("x64"));

        setRelease({
          version: (data.tag_name || "Latest").replace(/^desktop-/, ""),
          windowsSetupUrl: windowsSetup?.browser_download_url,
          macosArm64DmgUrl: macArm?.browser_download_url,
          macosX64DmgUrl: macIntel?.browser_download_url,
        });
      })
      .catch(() => {});
  }, []);

  const primaryCta = (() => {
    if (platform === "windows") {
      return {
        label: "Download for Windows (.exe)",
        href: release.windowsSetupUrl || `https://github.com/${GITHUB_REPO}/releases/latest`,
        sub: "Windows 10 & Windows 11 (64-bit) • Lightweight ~8 MB installer",
      };
    }
    if (platform === "macos-arm64") {
      return {
        label: "Download for macOS — Apple Silicon (.dmg)",
        href: release.macosArm64DmgUrl || `https://github.com/${GITHUB_REPO}/releases/latest`,
        sub: "Macs with M1, M2, M3, or M4 chips • Signed & Apple-Notarized",
      };
    }
    if (platform === "macos-x64") {
      return {
        label: "Download for macOS — Intel (.dmg)",
        href: release.macosX64DmgUrl || `https://github.com/${GITHUB_REPO}/releases/latest`,
        sub: "Intel-based Macs (macOS 11+) • Signed & Apple-Notarized",
      };
    }
    return {
      label: "Download EzHog Desktop",
      href: `https://github.com/${GITHUB_REPO}/releases/latest`,
      sub: "Available for Windows 10/11 and macOS (Apple Silicon & Intel)",
    };
  })();

  return (
    <main className="mx-auto max-w-4xl px-6 py-16 text-center">
      <p className="text-sm font-semibold uppercase tracking-wider text-[#FF7F23]">
        EzHog Desktop {release.version}
      </p>
      <h1 className="mt-3 text-4xl font-bold tracking-tight text-[#1F2233]">
        EzHog: AI Form &amp; Quiz Builder for Desktop
      </h1>
      <p className="mx-auto mt-4 max-w-2xl text-base text-[#585863]">
        Fast native Windows and macOS app with System Tray / Menu Bar access, real-time OS
        notifications for new responses, keyboard shortcuts, and native CSV/JSON exports.
      </p>

      <div className="mt-8 flex flex-col items-center gap-3">
        <a
          href={primaryCta.href}
          className="inline-flex items-center justify-center rounded-full bg-[#FF7F23] px-8 py-4 text-base font-semibold text-white shadow-md transition hover:bg-[#E56A12]"
        >
          {primaryCta.label}
        </a>
        <p className="text-xs text-[#6B7280]">{primaryCta.sub}</p>
      </div>

      <div className="mt-12 grid gap-4 text-left sm:grid-cols-3">
        <a
          href={release.windowsSetupUrl || `https://github.com/${GITHUB_REPO}/releases/latest`}
          className="rounded-2xl border border-[#E5E7EB] bg-white p-5 transition hover:border-[#FF7F23]"
        >
          <h2 className="font-semibold text-[#1F2233]">Windows (Direct)</h2>
          <p className="mt-1 text-xs text-[#6B7280]">Windows 10/11 64-bit NSIS `.exe` installer</p>
        </a>

        <a
          href={release.macosArm64DmgUrl || `https://github.com/${GITHUB_REPO}/releases/latest`}
          className="rounded-2xl border border-[#E5E7EB] bg-white p-5 transition hover:border-[#FF7F23]"
        >
          <h2 className="font-semibold text-[#1F2233]">macOS (Apple Silicon)</h2>
          <p className="mt-1 text-xs text-[#6B7280]">M1 / M2 / M3 / M4 signed &amp; notarized `.dmg`</p>
        </a>

        <a
          href={release.macosX64DmgUrl || `https://github.com/${GITHUB_REPO}/releases/latest`}
          className="rounded-2xl border border-[#E5E7EB] bg-white p-5 transition hover:border-[#FF7F23]"
        >
          <h2 className="font-semibold text-[#1F2233]">macOS (Intel)</h2>
          <p className="mt-1 text-xs text-[#6B7280]">Intel x86_64 signed &amp; notarized `.dmg`</p>
        </a>
      </div>

      <div className="mt-8">
        <a
          href={MICROSOFT_STORE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-xl border border-[#1F2233] bg-[#1F2233] px-5 py-3 text-sm font-semibold text-white transition hover:opacity-90"
        >
          Get it from Microsoft Store (Digitronix Tech LLC)
        </a>
      </div>
    </main>
  );
}
