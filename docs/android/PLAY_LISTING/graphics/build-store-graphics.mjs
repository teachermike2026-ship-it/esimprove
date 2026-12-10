// Builds the Play icon (512x512) and feature graphic (1024x500) from the brand mark.
import { createRequire } from "node:module";
import { readFileSync, mkdirSync } from "node:fs";
import path from "node:path";
const repo = process.argv[2];
const require = createRequire(path.join(repo, "package.json"));
const sharp = require("sharp");
const out = path.join(repo, "docs/android/PLAY_LISTING/graphics");
mkdirSync(out, { recursive: true });
const mark = readFileSync(path.join(repo, "public/brand/esimprove-mark.svg"));

// Play icon: full-bleed white square, mark at ~70 % (Play adds its own rounded mask).
const markIcon = await sharp(mark, { density: 1200 }).resize(360, 360, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
await sharp({ create: { width: 512, height: 512, channels: 4, background: "#ffffff" } })
  .composite([{ input: markIcon, gravity: "center" }])
  .png()
  .toFile(path.join(out, "play-icon-512.png"));

// Feature graphic: white background, mark + wordmark, one neutral line. No prices, no claims.
const markFg = await sharp(mark, { density: 1200 }).resize(190, 190, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
const text = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="500">
  <rect width="1024" height="500" fill="#ffffff"/>
  <rect x="0" y="470" width="1024" height="30" fill="#edf8ec"/>
  <text x="400" y="235" font-family="Segoe UI, Arial, sans-serif" font-weight="700" font-size="96" fill="#11182c">Esim<tspan fill="#237e38">prove</tspan></text>
  <text x="404" y="300" font-family="Segoe UI, Arial, sans-serif" font-size="34" fill="#4f5665">Your travel eSIMs, QR codes</text>
  <text x="404" y="344" font-family="Segoe UI, Arial, sans-serif" font-size="34" fill="#4f5665">and install guides in one place</text>
</svg>`;
await sharp(Buffer.from(text))
  .composite([{ input: markFg, left: 170, top: 140 }])
  .flatten({ background: "#ffffff" })
  .removeAlpha()
  .png()
  .toFile(path.join(out, "feature-graphic-1024x500.png"));
for (const f of ["play-icon-512.png", "feature-graphic-1024x500.png"]) {
  const m = await sharp(path.join(out, f)).metadata();
  console.log(f, m.width, m.height, m.channels, m.hasAlpha);
}
