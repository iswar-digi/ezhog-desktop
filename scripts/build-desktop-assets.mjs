import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");

const mode = process.argv[2] || "all";
const isDebug = process.env.TAURI_ENV_DEBUG === "1" || process.env.TAURI_ENV_DEBUG === "true";

function loadDotEnv() {
  const envFile = path.join(ROOT, ".env.local");
  const fallbackFile = path.join(ROOT, ".env");
  const target = fs.existsSync(envFile) ? envFile : fs.existsSync(fallbackFile) ? fallbackFile : null;
  if (!target) return;

  for (const rawLine of fs.readFileSync(target, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

function buildEnvObject() {
  const defaults = {
    VITE_EZHOG_APP_ORIGIN: "https://app.ezhog.com",
    VITE_EZHOG_MARKETING_ORIGIN: "https://www.ezhog.com",
    VITE_EZHOG_API_ORIGIN: "https://api.ezhog.com",
    VITE_EZHOG_DESKTOP_OAUTH_MODE: "auto",
    VITE_MAC_APP_STORE: "false",
    VITE_MICROSOFT_STORE: "false",
  };
  return Object.fromEntries(
    Object.entries(defaults).map(([k, v]) => [k, process.env[k] ?? v]),
  );
}

function buildEnvBanner() {
  return `globalThis.__EZHOG_BUILD_ENV__ = ${JSON.stringify(buildEnvObject())};`;
}

async function buildBridge() {
  const outDir = path.join(ROOT, "src-tauri", "generated");
  fs.mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, "desktop-bridge.js");

  await esbuild.build({
    entryPoints: [path.join(ROOT, "src", "bridge", "index.ts")],
    bundle: true,
    format: "iife",
    globalName: "EzHogDesktopBridge",
    platform: "browser",
    target: ["es2020"],
    minify: !isDebug,
    sourcemap: false,
    outfile: outFile,
    logLevel: "error",
    banner: { js: buildEnvBanner() },
  });

  console.log(`Built desktop bridge -> ${path.relative(ROOT, outFile)}`);
}

async function buildShell() {
  const distDir = path.join(ROOT, "dist");
  const assetsDir = path.join(distDir, "assets");
  fs.rmSync(distDir, { recursive: true, force: true });
  fs.mkdirSync(assetsDir, { recursive: true });

  // Copy public/ static assets (e.g. ezhog-icon.png)
  const publicDir = path.join(ROOT, "public");
  if (fs.existsSync(publicDir)) {
    fs.cpSync(publicDir, distDir, { recursive: true });
  }

  const result = await esbuild.build({
    entryPoints: [path.join(ROOT, "src", "shell", "main.ts")],
    bundle: true,
    format: "esm",
    platform: "browser",
    target: ["chrome105", "safari14"],
    minify: !isDebug,
    sourcemap: isDebug,
    outdir: assetsDir,
    entryNames: "main-[hash]",
    metafile: true,
    banner: { js: buildEnvBanner() },
  });

  const outputs = Object.keys(result.metafile.outputs);
  const jsOut = outputs.find((o) => o.endsWith(".js"));
  const cssOut = outputs.find((o) => o.endsWith(".css"));

  const jsRel = jsOut ? `/${path.relative(distDir, jsOut).replace(/\\/g, "/")}` : "/assets/main.js";
  const cssRel = cssOut ? `/${path.relative(distDir, cssOut).replace(/\\/g, "/")}` : "";

  let html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  html = html.replace(
    /<script\s+type="module"\s+src="\/src\/shell\/main\.ts"><\/script>/,
    `${cssRel ? `<link rel="stylesheet" href="${cssRel}" />\n    ` : ""}<script type="module" src="${jsRel}"></script>`,
  );

  fs.writeFileSync(path.join(distDir, "index.html"), html, "utf8");
  console.log(`Built desktop boot shell -> ${path.relative(ROOT, distDir)}/`);
}

async function main() {
  loadDotEnv();
  if (mode === "bridge" || mode === "all") {
    await buildBridge();
  }
  if (mode === "shell" || mode === "all") {
    await buildShell();
  }
}

main().catch((err) => {
  console.error("Desktop asset build failed:", err);
  process.exit(1);
});
