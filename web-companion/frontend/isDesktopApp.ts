/**
 * Clean utility helper for the EzHog Next.js web codebase (`src/lib/isDesktopApp.ts`).
 * Safe during SSR and inside standard browsers.
 */
export function isDesktopApp(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}
