import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");
const SOURCE_PNG = path.join(ROOT, "assets", "ezhog-hedgehog.png");
const SOURCE_SVG = path.join(ROOT, "assets", "ezhog-mark.svg");
const OUT_DIR = path.join(ROOT, "src-tauri", "icons");

fs.mkdirSync(OUT_DIR, { recursive: true });

/**
 * Creates a rounded macOS/modern desktop app icon on a clean warm-white surface
 * with subtle border so the EzHog orange hedgehog stands out on both light and dark docks/taskbars.
 */
async function buildAppMasterPng(size = 1024) {
  const radius = Math.round(size * 0.225);
  const padding = Math.round(size * 0.08);
  const bgSvg = Buffer.from(`
    <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#FFFFFF"/>
          <stop offset="100%" stop-color="#FFF4EB"/>
        </linearGradient>
      </defs>
      <rect x="${padding * 0.4}" y="${padding * 0.4}" width="${size - padding * 0.8}" height="${size - padding * 0.8}" rx="${radius}" ry="${radius}" fill="url(#bg)" stroke="#FFD8BA" stroke-width="${Math.max(2, Math.round(size * 0.012))}"/>
    </svg>
  `);

  const markSize = Math.round(size * 0.72);
  let markBuf;
  if (fs.existsSync(SOURCE_PNG)) {
    markBuf = await sharp(SOURCE_PNG)
      .resize(markSize, markSize, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toBuffer();
  } else {
    markBuf = await sharp(SOURCE_SVG, { density: 600 })
      .resize(markSize, markSize, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toBuffer();
  }

  return sharp(bgSvg)
    .composite([{ input: markBuf, gravity: "centre" }])
    .png()
    .toBuffer();
}

/**
 * Encodes a multi-size Windows .ico container embedding PNG entries (supported since Windows Vista+).
 */
function encodeIco(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // icon type
  header.writeUInt16LE(entries.length, 4);

  const dirEntries = [];
  let offset = 6 + entries.length * 16;

  for (const { size, data } of entries) {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size >= 256 ? 0 : size, 0);
    entry.writeUInt8(size >= 256 ? 0 : size, 1);
    entry.writeUInt8(0, 2); // color palette
    entry.writeUInt8(0, 3); // reserved
    entry.writeUInt16LE(1, 4); // color planes
    entry.writeUInt16LE(32, 6); // bits per pixel
    entry.writeUInt32LE(data.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += data.length;
    dirEntries.push(entry);
  }

  return Buffer.concat([header, ...dirEntries, ...entries.map((e) => e.data)]);
}

/**
 * Encodes a valid macOS .icns container using PNG-based Apple OSType icons.
 */
function encodeIcns(entries) {
  const chunks = entries.map(({ type, data }) => {
    const chunkHeader = Buffer.alloc(8);
    chunkHeader.write(type, 0, 4, "ascii");
    chunkHeader.writeUInt32BE(data.length + 8, 4);
    return Buffer.concat([chunkHeader, data]);
  });

  const totalSize = 8 + chunks.reduce((sum, buf) => sum + buf.length, 0);
  const fileHeader = Buffer.alloc(8);
  fileHeader.write("icns", 0, 4, "ascii");
  fileHeader.writeUInt32BE(totalSize, 4);

  return Buffer.concat([fileHeader, ...chunks]);
}

/**
 * Generates a pure monochrome template icon (black silhouette + alpha channel only)
 * for macOS Menu Bar `icon_as_template(true)`, cleanly punching out the white
 * face, pen nib, and sparkle cutouts as transparent alpha pixels.
 */
async function buildMacTemplateTrayIcon(size = 44) {
  const { data, info } = await sharp(SOURCE_PNG)
    .resize(Math.round(size * 0.9), Math.round(size * 0.9), {
      fit: "contain",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const a = data[i + 3];

    // Orange brand pixels have strong R-B contrast; white interior cutouts have high R,G,B and low saturation.
    const orangeSignal = Math.max(0, r - b);
    const outAlpha = a === 0 ? 0 : Math.min(255, Math.round((orangeSignal / 180) * a));

    data[i] = 0;
    data[i + 1] = 0;
    data[i + 2] = 0;
    data[i + 3] = outAlpha < 24 ? 0 : outAlpha;
  }

  const innerPng = await sharp(data, {
    raw: { width: info.width, height: info.height, channels: 4 },
  })
    .png()
    .toBuffer();

  return sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([{ input: innerPng, gravity: "centre" }])
    .png()
    .toBuffer();
}

async function main() {
  console.log("Generating EzHog desktop icons from official brand assets...");
  const master1024 = await buildAppMasterPng(1024);

  const resizeMaster = (size) =>
    sharp(master1024)
      .resize(size, size, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toBuffer();

  // Core Tauri PNG icons
  await fs.promises.writeFile(path.join(OUT_DIR, "icon.png"), master1024);
  await fs.promises.writeFile(path.join(OUT_DIR, "32x32.png"), await resizeMaster(32));
  await fs.promises.writeFile(path.join(OUT_DIR, "128x128.png"), await resizeMaster(128));
  await fs.promises.writeFile(path.join(OUT_DIR, "128x128@2x.png"), await resizeMaster(256));

  // Windows Store / AppX logos
  const storeLogos = [
    ["Square30x30Logo.png", 30],
    ["Square44x44Logo.png", 44],
    ["Square71x71Logo.png", 71],
    ["Square89x89Logo.png", 89],
    ["Square107x107Logo.png", 107],
    ["Square142x142Logo.png", 142],
    ["Square150x150Logo.png", 150],
    ["Square284x284Logo.png", 284],
    ["Square310x310Logo.png", 310],
    ["StoreLogo.png", 50],
  ];
  for (const [filename, size] of storeLogos) {
    await fs.promises.writeFile(path.join(OUT_DIR, filename), await resizeMaster(size));
  }

  // Windows multi-resolution .ico
  const icoSizes = [16, 24, 32, 48, 64, 128, 256];
  const icoEntries = [];
  for (const size of icoSizes) {
    icoEntries.push({ size, data: await resizeMaster(size) });
  }
  await fs.promises.writeFile(path.join(OUT_DIR, "icon.ico"), encodeIco(icoEntries));

  // macOS multi-resolution .icns
  const icnsSpecs = [
    ["icp4", 16],
    ["icp5", 32],
    ["icp6", 64],
    ["ic07", 128],
    ["ic08", 256],
    ["ic09", 512],
    ["ic10", 1024],
  ];
  const icnsEntries = [];
  for (const [type, size] of icnsSpecs) {
    icnsEntries.push({ type, data: await resizeMaster(size) });
  }
  await fs.promises.writeFile(path.join(OUT_DIR, "icon.icns"), encodeIcns(icnsEntries));

  // Tray icons: crisp color icon for Windows & monochrome template icon for macOS
  const trayColor = await sharp(SOURCE_PNG)
    .resize(64, 64, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();
  await fs.promises.writeFile(path.join(OUT_DIR, "tray-icon-color.png"), trayColor);

  const trayTemplate = await buildMacTemplateTrayIcon(44);
  await fs.promises.writeFile(path.join(OUT_DIR, "tray-icon-template.png"), trayTemplate);

  // Also copy crisp icon to public/ for local desktop shell splash screen
  const publicDir = path.join(ROOT, "public");
  fs.mkdirSync(publicDir, { recursive: true });
  await fs.promises.writeFile(path.join(publicDir, "ezhog-icon.png"), await resizeMaster(256));

  console.log("Generated all EzHog desktop icons in src-tauri/icons/");
}

main().catch((err) => {
  console.error("Failed to generate icons:", err);
  process.exit(1);
});
