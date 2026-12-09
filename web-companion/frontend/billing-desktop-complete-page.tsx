"use client";

import { useEffect } from "react";
import { useSearchParams } from "next/navigation";

/**
 * Drop-in Next.js page for `https://www.ezhog.com/billing/desktop-complete`
 * (`src/app/billing/desktop-complete/page.tsx`).
 *
 * Triggered by Stripe Checkout `success_url` for desktop upgrades & add-on packs.
 * Automatically fires `ezhog://billing/refresh` so the desktop app refocuses and
 * unlocks Pro/Business entitlements immediately.
 */
export default function BillingDesktopCompletePage() {
  const searchParams = useSearchParams();
  const sessionId = searchParams.get("session_id")?.trim() || "";
  const deepLink = sessionId
    ? `ezhog://billing/refresh?session_id=${encodeURIComponent(sessionId)}`
    : "ezhog://billing/refresh";

  useEffect(() => {
    window.location.href = deepLink;
  }, [deepLink]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#FCF6F1] p-6">
      <div className="w-full max-w-md rounded-3xl border border-[#E5E7EB] bg-white p-8 text-center shadow-sm">
        <h1 className="text-2xl font-bold text-[#1F2233]">Payment Confirmed!</h1>
        <p className="mt-3 text-sm leading-relaxed text-[#585863]">
          Opening EzHog Desktop to unlock your updated plan and response quotas immediately.
          You can close this tab once EzHog Desktop comes to the front.
        </p>

        <a
          href={deepLink}
          className="mt-6 inline-flex w-full items-center justify-center rounded-full bg-[#FF7F23] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#E56A12]"
        >
          Return to EzHog Desktop
        </a>
      </div>
    </main>
  );
}
