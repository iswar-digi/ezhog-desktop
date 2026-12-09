# EzHog Desktop App (Windows `.exe` & macOS `.dmg`)

**EzHog: AI Form & Quiz Builder** — lightweight, native Windows & macOS desktop application built with **Tauri v2**, wrapping your live EzHog workspace (`https://app.ezhog.com`) with zero duplicate UI maintenance and genuine native desktop capabilities.

- **Product Name:** `EzHog`
- **Window Title:** `EzHog: AI Form & Quiz Builder`
- **Publisher:** `Digitronix Tech LLC`
- **Bundle Identifier:** `com.ezhog.desktop` *(separate from mobile `com.ezhog.app`)*
- **Custom Deep-Link Scheme:** `ezhog://`

---

## Features Implemented

1. **Zero Duplicate UI Maintenance**
   - Local instant-boot splash & offline retry shell (`dist/`) transitions seamlessly into `https://app.ezhog.com/workspace` (or `/login` when signed out).
   - Compiled TypeScript desktop bridge (`src/bridge/index.ts` → `src-tauri/generated/desktop-bridge.js`) injected via Tauri v2 `initialization_script` + trusted `remote.urls` capabilities.
   - Automatically strips public marketing headers, public footers, cookie consent banners, and "Download App" CTAs inside Desktop.

2. **Window UX & Single Instance**
   - Default `1280×820`, min `960×640`, centered on first launch.
   - `tauri-plugin-window-state` persists window size, screen coordinates, and maximized/fullscreen state across restarts.
   - `tauri-plugin-single-instance` (with `deep-link` feature) focuses the existing window on duplicate launch or `ezhog://` activation.

3. **System-Browser OAuth & Deep-Link Handshake (`ezhog://`)**
   - Intercepts Google, Apple, Microsoft, Facebook, LinkedIn, and Yahoo OAuth flows so embedded WebViews never hit blocked OAuth screens.
   - Works **out of the box today** with your live production `/api/auth/mobile-handoff` (`ezhog://auth-callback?handoff=...`) AND supports `/api/auth/desktop/start` + `POST /api/auth/desktop/exchange` (`ezhog://auth/callback?code=...`).

4. **Unified Stripe Billing (0% Store Commission) & Cross-Platform Protection**
   - Stripe Checkout (`checkout.stripe.com`) and Stripe Customer Portal (`billing.stripe.com`) open cleanly in the default OS browser.
   - Returning via `ezhog://billing/refresh` (or refocusing EzHog Desktop) immediately refreshes `/api/stripe/billing-status` and `/api/workspace-features/entitlements`.
   - Respects active `google_play` and `apple_iap` subscriptions with double-billing protection.
   - Compile-time `VITE_MAC_APP_STORE=false` toggle ready for future sandboxed Mac App Store builds.

5. **Native Desktop Capabilities**
   - **Real-Time OS Notifications:** Background polling alerts Windows Toast / macOS Notification Center when forms receive new responses; clicking opens `/item/<formId>/results/responses`.
   - **System Tray (Windows) & Top Menu Bar (macOS):** Crisp color icon on Windows & monochrome template icon (`icon_as_template(true)`) on macOS with:
     - Open EzHog Dashboard
     - `+ Create New Form / Quiz`
     - Copy Latest Form Share Link
     - Pause Notifications *(checkable toggle synced with Desktop Settings)*
     - Desktop Settings…
     - Check for Updates…
     - Quit EzHog
   - **Native Application Menus & Shortcuts:**
     - `Cmd/Ctrl + N` → Create New Form / Quiz
     - `Cmd/Ctrl + K` → Quick Form & Response Search Palette
     - `Cmd/Ctrl + Shift + C` → Copy Active Form Share URL
     - `Cmd/Ctrl + Shift + E` → Export Current Form Responses (CSV / JSON)
     - `Cmd/Ctrl + ,` → Account & Desktop Settings
   - **Native File System Exports & External Link Guard:** Intercepts downloads (`<a download>` + `on_download`) to save natively with **Open File** & **Show in Explorer / Reveal in Finder** actions; opens external/legal/public `/play/` links in default OS browser.

6. **Cryptographic Auto-Updater & Microsoft Store Support**
   - Ed25519-signed updates via `tauri-plugin-updater` + `tauri-plugin-process`, silent check 5 seconds after launch, non-blocking in-app restart banner.
   - Dedicated `src-tauri/tauri.microsoftstore.conf.json` + `--no-default-features --features microsoft-store` build that bundles the offline WebView2 installer (`webviewInstallMode: { type: "offlineInstaller" }`), supports silent `/S` NSIS installation, and disables the self-updater automatically.

---

## Project Structure

```text
ezhog-desktop/
├── .github/workflows/
│   ├── desktop-ci.yml            # PR / push verification on Windows & macOS
│   └── desktop-release.yml       # Tag-triggered Windows .exe, MS Store .exe & macOS .dmg builds
├── assets/                       # Official EzHog vector/bitmap brand assets
├── scripts/
│   └── generate-icons.mjs        # Generates .ico, .icns, Store logos & tray icons
├── src/
│   ├── shared/                   # Pure env, URL classification, deep-link & notification logic
│   ├── shell/                    # Local instant-boot splash & offline fallback UI
│   └── bridge/                   # Injected desktop bridge bundled to desktop-bridge.js
├── src-tauri/
│   ├── capabilities/default.json # Local + trusted app.ezhog.com remote IPC capabilities
│   ├── icons/                    # Generated Windows, macOS, Store & Tray icons
│   ├── src/                      # Modular Rust backend (tray, menu, deep_link, commands, config)
│   ├── Cargo.toml
│   ├── Entitlements.plist        # macOS Hardened Runtime entitlements
│   ├── tauri.conf.json           # Direct Website Distribution config
│   └── tauri.microsoftstore.conf.json # Microsoft Store Offline NSIS config
├── tests/                        # Vitest unit tests
├── web-companion/                # Optional drop-in files for EzHog Backend & Frontend repos
└── DEPLOYMENT_GUIDE.md           # Complete GitHub Secrets, Apple Notarization & MS Store guide
```

---

## Quick Commands

```bash
# Install dependencies
npm install

# Run TypeScript checks & unit tests
npm run typecheck
npm test

# Regenerate all Windows (.ico), macOS (.icns), Store & tray icons
npm run icons:generate

# Build injected desktop bridge + local shell
npm run build

# Local desktop development (requires Rust + C++ Build Tools on Windows, or Xcode CLT on macOS)
npm run tauri:dev

# Local production builds
npm run tauri:build          # Direct website installer
npm run tauri:build:msstore  # Microsoft Store offline installer (supports /S)
```

For full cloud CI/CD build instructions (no Mac required!), Apple Notarization, Ed25519 updater keys, and Microsoft Partner Center submission, see [DEPLOYMENT_GUIDE.md](./DEPLOYMENT_GUIDE.md).
