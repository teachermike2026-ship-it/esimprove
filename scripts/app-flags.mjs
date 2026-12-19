/**
 * Small WebP copies of public/flags/*.svg for the Android app's lists
 * (public/flags/app). Some flags are 100-180 KB drawings the phone had to
 * parse while scrolling; the copies are about 1-3 KB pictures.
 * Run `node scripts/app-flags.mjs` after adding a flag.
 */
import { mkdirSync, readdirSync } from "node:fs";
import sharp from "sharp";

mkdirSync("public/flags/app", { recursive: true });
for (const file of readdirSync("public/flags").filter((name) => name.endsWith(".svg"))) {
  await sharp(`public/flags/${file}`, { density: 144 })
    .resize(192, 144, { fit: "fill" })
    .webp({ quality: 82, alphaQuality: 90, effort: 6 })
    .toFile(`public/flags/app/${file.replace(".svg", ".webp")}`);
}
