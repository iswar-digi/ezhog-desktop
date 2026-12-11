import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");

function readJson(relPath) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, relPath), "utf8"));
}

function readText(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

function assertExists(relPath) {
  const full = path.join(ROOT, relPath);
  assert.ok(fs.existsSync(full), `Expected file to exist: ${relPath}`);
}

function verifyTauriConfigs() {
  const pkg = readJson("package.json");
  const tauriConf = readJson("src-tauri/tauri.conf.json");
  const msConf = readJson("src-tauri/tauri.microsoftstore.conf.json");
  const capConf = readJson("src-tauri/capabilities/default.json");

  assert.equal(tauriConf.productName, "EzHog");
  assert.equal(tauriConf.version, pkg.version, "tauri.conf.json version should match package.json");
  assert.equal(tauriConf.identifier, "com.ezhog.desktop");
  assert.equal(tauriConf.bundle.publisher, "Digitronix Tech LLC");
  assert.notEqual(
    tauriConf.bundle.publisher,
    tauriConf.productName,
    "Publisher must differ from productName per Microsoft Store rules",
  );
  assert.deepEqual(tauriConf.plugins["deep-link"].desktop.schemes, ["ezhog"]);
  assert.equal(tauriConf.bundle.createUpdaterArtifacts, true);
  assert.equal(tauriConf.bundle.macOS.hardenedRuntime, true);
  assert.equal(tauriConf.bundle.macOS.entitlements, "Entitlements.plist");

  // Microsoft Store offline installer config
  assert.equal(msConf.bundle.publisher, "Digitronix Tech LLC");
  assert.equal(msConf.bundle.windows.webviewInstallMode.type, "offlineInstaller");
  assert.equal(msConf.bundle.createUpdaterArtifacts, false);

  // Capabilities
  assert.ok(Array.isArray(capConf.remote?.urls), "remote.urls must be defined in capabilities");
  assert.ok(capConf.remote.urls.includes("https://app.ezhog.com/*"));
  assert.ok(capConf.permissions.includes("deep-link:default"));
  assert.ok(capConf.permissions.includes("opener:default"));
  assert.ok(capConf.permissions.includes("notification:default"));
  assert.ok(capConf.permissions.includes("store:default"));
  assert.ok(capConf.permissions.includes("window-state:default"));
  assert.ok(
    capConf.permissions.includes("allow-desktop-clear-auth-cookies"),
    "capabilities/default.json must grant allow-desktop-clear-auth-cookies",
  );
  const buildRs = readText("src-tauri/build.rs");
  assert.ok(
    buildRs.includes('"desktop_clear_auth_cookies"'),
    "src-tauri/build.rs app_manifest must register desktop_clear_auth_cookies",
  );

  // Referenced icons exist
  for (const iconRel of tauriConf.bundle.icon) {
    assertExists(`src-tauri/${iconRel}`);
  }
  assertExists("src-tauri/icons/tray-icon-color.png");
  assertExists("src-tauri/icons/tray-icon-template.png");
}

function verifyBinaryIcons() {
  const ico = fs.readFileSync(path.join(ROOT, "src-tauri/icons/icon.ico"));
  assert.equal(ico.readUInt16LE(0), 0, "ICO reserved header must be 0");
  assert.equal(ico.readUInt16LE(2), 1, "ICO type must be 1");
  assert.ok(ico.readUInt16LE(4) >= 5, "ICO must contain multiple icon sizes");

  const icns = fs.readFileSync(path.join(ROOT, "src-tauri/icons/icon.icns"));
  assert.equal(icns.subarray(0, 4).toString("ascii"), "icns", "ICNS magic header");
  assert.equal(icns.readUInt32BE(4), icns.length, "ICNS total file length header");

  const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const pngFile of [
    "src-tauri/icons/icon.png",
    "src-tauri/icons/32x32.png",
    "src-tauri/icons/128x128.png",
    "src-tauri/icons/128x128@2x.png",
    "src-tauri/icons/tray-icon-color.png",
    "src-tauri/icons/tray-icon-template.png",
  ]) {
    const buf = fs.readFileSync(path.join(ROOT, pngFile));
    assert.ok(buf.subarray(0, 8).equals(pngSig), `Valid PNG signature required for ${pngFile}`);
  }
}

function verifyEntitlementsAndRust() {
  const plist = readText("src-tauri/Entitlements.plist");
  assert.ok(plist.includes("com.apple.security.cs.allow-jit"));
  assert.ok(plist.includes("com.apple.security.network.client"));
  assert.ok(plist.includes("com.apple.security.files.user-selected.read-write"));

  const cargoToml = readText("src-tauri/Cargo.toml");
  for (const dep of [
    "tauri-plugin-deep-link",
    "tauri-plugin-single-instance",
    "tauri-plugin-window-state",
    "tauri-plugin-opener",
    "tauri-plugin-notification",
    "tauri-plugin-dialog",
    "tauri-plugin-fs",
    "tauri-plugin-store",
    "tauri-plugin-clipboard-manager",
    "tauri-plugin-process",
    "tauri-plugin-updater",
  ]) {
    assert.ok(cargoToml.includes(dep), `Cargo.toml missing dependency: ${dep}`);
  }

  const libRs = readText("src-tauri/src/lib.rs");
  const singleIdx = libRs.indexOf("tauri_plugin_single_instance::init");
  const deepIdx = libRs.indexOf("tauri_plugin_deep_link::init");
  assert.ok(singleIdx > 0 && deepIdx > 0, "Both single-instance and deep-link plugins must be initialized");
  assert.ok(
    singleIdx < deepIdx,
    "tauri_plugin_single_instance MUST be registered BEFORE tauri_plugin_deep_link",
  );
  assert.ok(libRs.includes("register_all()"), "Windows/Linux startup deep-link registration required");
  assert.ok(libRs.includes("1280.0, 820.0"), "Default window size 1280x820 required");
  assert.ok(libRs.includes("960.0, 640.0"), "Minimum window size 960x640 required");

  const workflow = readText(".github/workflows/desktop-release.yml");
  assert.ok(workflow.includes("tauri-apps/tauri-action@v1"));
  assert.ok(workflow.includes("aarch64-apple-darwin"));
  assert.ok(workflow.includes("x86_64-apple-darwin"));
  assert.ok(workflow.includes("x86_64-pc-windows-msvc"));
  assert.ok(workflow.includes("tauri.microsoftstore.conf.json"));
  assert.ok(workflow.includes("APPLE_API_KEY"));
  assert.ok(workflow.includes("APPLE_API_ISSUER"));
  assert.ok(workflow.includes("APPLE_API_KEY_PATH"));
  assert.ok(workflow.includes("TAURI_SIGNING_PRIVATE_KEY"));
}

verifyTauriConfigs();
verifyBinaryIcons();
verifyEntitlementsAndRust();
console.log("All EzHog Desktop configuration, icon, Rust, capability, and CI checks passed!");
