import { defineConfig } from "vite";
import path from "node:path";

/**
 * Bundles the injected desktop bridge into a single standalone IIFE file
 * (`src-tauri/generated/desktop-bridge.js`) that Rust embeds via `include_str!`
 * and injects into the EzHog WebView via `WebviewWindowBuilder::initialization_script`.
 */
export default defineConfig({
  clearScreen: false,
  envPrefix: ["VITE_", "TAURI_ENV_*"],
  build: {
    target: "es2020",
    minify: !process.env.TAURI_ENV_DEBUG ? "esbuild" : false,
    sourcemap: false,
    outDir: path.resolve(__dirname, "src-tauri/generated"),
    emptyOutDir: false,
    lib: {
      entry: path.resolve(__dirname, "src/bridge/index.ts"),
      name: "EzHogDesktopBridge",
      formats: ["iife"],
      fileName: () => "desktop-bridge.js",
    },
    rollupOptions: {
      output: {
        inlineDynamicImports: true,
      },
    },
  },
});
