"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";

/**
 * Drop-in Next.js page for `https://www.ezhog.com/auth/desktop-complete`
 * (`src/app/auth/desktop-complete/page.tsx`).
 *
 * Receives the short-lived, single-use authorization code (60s TTL) from
 * `/api/auth/desktop/start` and triggers `ezhog://auth/callback?code=...`.
 */
export default function AuthDesktopCompletePage() {
  const searchParams = useSearchParams();
  const code = searchParams.get("code")?.trim() || "";
  const nextPath = searchParams.get("next")?.trim() || "/workspace";
  const [launched, setLaunched] = useState(false);

  const deepLink = code
    ? `ezhog://auth/callback?code=${encodeURIComponent(code)}&next=${encodeURIComponent(nextPath)}`
    : "";

  useEffect(() => {
    if (!deepLink) return;
    setLaunched(true);
    window.location.href = deepLink;
  }, [deepLink]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#FCF6F1] p-6">
      <div className="w-full max-w-md rounded-3xl border border-[#E5E7EB] bg-white p-8 text-center shadow-sm">
        <h1 className="text-2xl font-bold text-[#1F2233]">
          {code ? "You're signed in to EzHog" : "Sign-in link expired"}
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[#585863]">
          {code
            ? launched
              ? "Returning you to the EzHog Desktop app now. You can safely close this browser tab."
              : "Click the button below to return to the EzHog Desktop app."
            : "This one-time sign-in code is missing or expired. Please start sign-in again from the EzHog Desktop app."}
        </p>

        {deepLink && (
          <a
            href={deepLink}
            className="mt-6 inline-flex w-full items-center justify-center rounded-full bg-[#FF7F23] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#E56A12]"
          >
            Open EzHog Desktop
          </a>
        )}
      </div>
    </main>
  );
}
