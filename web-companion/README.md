# EzHog Web & Backend Companion Integration Pack

## Works on Day 1 Without Any Web/Backend Redeploy!

The `ezhog-desktop` Tauri v2 app **already works out of the box** against your live production `https://app.ezhog.com` deployment because:
- `https://app.ezhog.com/api/auth/mobile-handoff` and `/login?mobile_oauth=1` **already exist** in your Next.js frontend and mint an encrypted JWE token redirecting to `ezhog://auth-callback?handoff=...&next=/workspace`.
- `https://app.ezhog.com/api/quiz-builder/items`, `/api/stripe/*`, `/api/account/billing/overview`, and `/api/workspace-features/entitlements` **already exist** and are called same-origin with your WebView session cookies.

## Optional Companion Upgrades (Drop-in Files)

Whenever you next deploy your backend or frontend repos, you can drop in these optional enhancements:

| File | Target Location | Purpose |
| --- | --- | --- |
| `backend/desktop-auth.ts` | `EZHog-Backend/backend/src/routes/auth/desktop.ts` | Dedicated `GET /api/auth/desktop/start` + `POST /api/auth/desktop/exchange` (60s single-use code flow) |
| `frontend/isDesktopApp.ts` | `EZhog-Frontend/src/lib/isDesktopApp.ts` | Clean `isDesktopApp()` check for web React components |
| `frontend/auth-desktop-complete-page.tsx` | `EZhog-Frontend/src/app/auth/desktop-complete/page.tsx` | Clean browser confirmation screen triggering `ezhog://auth/callback?code=...` |
| `frontend/billing-desktop-complete-page.tsx` | `EZhog-Frontend/src/app/billing/desktop-complete/page.tsx` | Stripe Checkout confirmation page triggering `ezhog://billing/refresh` |
| `frontend/download-page.tsx` | `EZhog-Frontend/src/app/[locale]/download/page.tsx` | Auto-detecting Windows / macOS Apple Silicon / macOS Intel download page + Microsoft Store badge |

### Switching Desktop OAuth Mode to `/api/auth/desktop/start`
Once `backend/desktop-auth.ts` and `frontend/auth-desktop-complete-page.tsx` are live in production, you can optionally set `VITE_EZHOG_DESKTOP_OAUTH_MODE=desktop` in CI if you prefer the dedicated `/api/auth/desktop/start` endpoint over the existing `/login?mobile_oauth=1` handoff. Both flows are supported simultaneously by `ezhog-desktop`.
