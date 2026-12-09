# EzHog Desktop Deployment & Release Guide

This standalone repository builds signed **Windows `.exe`** (Direct + Microsoft Store Offline) and **macOS `.dmg`** (Apple Silicon `aarch64` + Intel `x86_64`) installers automatically via **GitHub Actions** — **no local Mac required**.

---

## Step 1: Push `ezhog-desktop` to Its Own GitHub Repository

Inside the `ezhog-desktop/` folder:

```bash
cd ezhog-desktop
git init -b main
git add .
git commit -m "feat: initial EzHog Windows & macOS Tauri v2 desktop app"
git remote add origin https://github.com/<YOUR_ORG>/ezhog-desktop.git
git push -u origin main
```

---

## Step 2: Generate Ed25519 Auto-Updater Signing Keys

Run once on any machine with Node installed (save the private key securely — **never commit it to git!**):

```bash
npx tauri signer generate -w ~/.tauri/ezhog.key
```

1. Copy the generated **public key** (`~/.tauri/ezhog.key.pub`) and paste it into:
   - `src-tauri/tauri.conf.json` → `plugins.updater.pubkey` *(and/or GitHub Secret `TAURI_UPDATER_PUBKEY`)*
2. Also update `OWNER/ezhog-desktop` in `src-tauri/tauri.conf.json` → `plugins.updater.endpoints`.
3. Add these secrets in GitHub (**Settings → Secrets and variables → Actions**):
   - `TAURI_SIGNING_PRIVATE_KEY`: full contents of `~/.tauri/ezhog.key`
   - `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`: password you entered when generating the key
   - `TAURI_UPDATER_PUBKEY`: contents of `~/.tauri/ezhog.key.pub`

---

## Step 3: Configure macOS Code Signing & Automated Apple Notarization

Use your existing **Digitronix Tech LLC** Apple Developer account:

1. **Export Developer ID Application `.p12`:**
   - In Apple Developer Portal → Certificates → Create/Download **Developer ID Application** certificate (distinct from iOS App Store certificates; uses bundle ID `com.ezhog.desktop`).
   - Export with private key as `ezhog-dev-id.p12` and base64-encode it:
     ```bash
     openssl base64 -A -in ezhog-dev-id.p12 -out ezhog-dev-id.base64.txt
     ```
2. **Create App Store Connect API Key (`.p8`):**
   - App Store Connect → Users and Access → Integrations → App Store Connect API → Generate API Key (**Developer** or **App Manager** role).
   - Note the **Key ID**, **Issuer ID**, and download the `.p8` file.
3. **Add macOS Secrets in GitHub Actions:**
   - `APPLE_CERTIFICATE`: single-line base64 string from `ezhog-dev-id.base64.txt`
   - `APPLE_CERTIFICATE_PASSWORD`: password for the `.p12`
   - `APPLE_SIGNING_IDENTITY`: `Developer ID Application: Digitronix Tech LLC (<APPLE_TEAM_ID>)`
   - `APPLE_TEAM_ID`: your 10-character Apple Team ID
   - `KEYCHAIN_PASSWORD`: any strong random string for the ephemeral CI keychain
   - `APPLE_API_KEY`: App Store Connect Key ID (e.g., `2X94XRXB43`)
   - `APPLE_API_ISSUER`: App Store Connect Issuer ID (UUID)
   - `APPLE_API_PRIVATE_KEY`: full contents of your `AuthKey_<KEY_ID>.p8` file (CI writes `~/.appstoreconnect/private_keys/AuthKey_<KEY_ID>.p8` and sets `APPLE_API_KEY_PATH` automatically!)

> **Tip — Instant Unsigned Dry-Run Build:** Even before adding Apple or Updater secrets, you can trigger **Actions → Desktop Release → Run workflow** to verify that `.exe` and `.dmg` installers compile cleanly across all 3 targets + Microsoft Store!

---

## Step 4: Cut a Release Tag to Build `.exe` + `.dmg`

```bash
git tag desktop-v1.0.0
git push origin desktop-v1.0.0
```

GitHub Actions (`.github/workflows/desktop-release.yml`) automatically produces and attaches to the GitHub Release:
1. `EzHog_1.0.0_x64-setup.exe` — Direct Windows 10/11 NSIS installer (~5–10 MB) + updater signature
2. `EzHog_1.0.0_x64-microsoft-store-setup.exe` — Microsoft Store offline WebView2 NSIS installer (self-updater disabled, supports `/S`)
3. `EzHog_1.0.0_aarch64.dmg` — Signed & Apple-Notarized macOS Apple Silicon (M1–M4) installer + `.app.tar.gz` updater bundle
4. `EzHog_1.0.0_x64.dmg` — Signed & Apple-Notarized macOS Intel installer + `.app.tar.gz` updater bundle
5. `latest.json` — Signed auto-updater manifest

---

## Step 5: Publish to Microsoft Store (0% Commission with Stripe)

1. Open [Microsoft Partner Center](https://partner.microsoft.com/dashboard) under **Digitronix Tech LLC**.
2. Create a new Win32 (EXE) app submission for **EzHog: AI Form & Quiz Builder** (`com.ezhog.desktop`).
3. Point the package URL to the release's `EzHog_<version>_x64-microsoft-store-setup.exe`.
4. Set **Installer parameters** to uppercase:
   ```text
   /S
   ```
5. Select **Use your own commerce system** (Stripe — 0% Microsoft Store revenue share for non-gaming SaaS apps).
6. Add legal & support links:
   - Privacy: `https://www.ezhog.com/privacy-policy/`
   - Terms: `https://www.ezhog.com/terms/`
   - Support: `social@ezhog.com`

---

## Optional: Local Windows Build Prerequisites

If you also want to compile `.exe` locally on your Windows PC (in addition to GitHub Actions):
1. Install **Microsoft C++ Build Tools** (Visual Studio Build Tools with *Desktop development with C++* workload).
2. Install **Rust** via [rustup.rs](https://rustup.rs).
3. Run:
   ```bash
   npm run tauri:build
   ```
