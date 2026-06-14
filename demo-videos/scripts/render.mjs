// Post-processing: zet de opgenomen Playwright-webm's om naar social-ready
// mp4's. Per feature twee varianten:
//   • landscape 1920×1080  → website, LinkedIn, YouTube
//   • vertical  1080×1920  → Instagram Reels / TikTok (geblurde achtergrondvulling)
// Cursor en onderschriften zitten al ingebrand in de opname (overlay-laag), dus
// hier geen aparte ondertitelstap.

import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const run = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REC = path.resolve(__dirname, "..", "recordings");
const OUT = path.resolve(__dirname, "..", "out");

async function ffmpeg(args) {
  await run("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", ...args]);
}

async function landscape(src, dest) {
  await ffmpeg([
    "-i", src,
    "-vf", "scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=#0c0f14,format=yuv420p",
    "-c:v", "libx264", "-preset", "slow", "-crf", "20",
    "-movflags", "+faststart", "-an",
    dest,
  ]);
}

async function vertical(src, dest) {
  // Geblurde, opgeschaalde achtergrond + de volledige feed gecentreerd erover.
  const filter = [
    "[0:v]split=2[bg][fg]",
    "[bg]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=24:6,eq=brightness=-0.06[bgb]",
    "[fg]scale=1080:-2[fgs]",
    "[bgb][fgs]overlay=(W-w)/2:(H-h)/2,format=yuv420p",
  ].join(";");
  await ffmpeg([
    "-i", src,
    "-filter_complex", filter,
    "-c:v", "libx264", "-preset", "slow", "-crf", "20",
    "-movflags", "+faststart", "-an",
    dest,
  ]);
}

async function main() {
  if (!fs.existsSync(REC)) {
    console.error(`Geen opnames gevonden in ${REC}. Run eerst: pnpm record`);
    process.exit(1);
  }
  fs.mkdirSync(OUT, { recursive: true });
  const webms = fs
    .readdirSync(REC)
    .filter((f) => f.endsWith(".webm") && !f.startsWith("_"))
    .sort();

  if (webms.length === 0) {
    console.error("Geen .webm-opnames om te renderen.");
    process.exit(1);
  }

  for (const file of webms) {
    const name = file.replace(/\.webm$/, "");
    const src = path.join(REC, file);
    const land = path.join(OUT, `${name}-landscape.mp4`);
    const vert = path.join(OUT, `${name}-vertical.mp4`);
    process.stdout.write(`▶ ${name}  …landscape`);
    await landscape(src, land);
    process.stdout.write("  …vertical");
    await vertical(src, vert);
    console.log("  ✓");
  }

  console.log(`\nKlaar. ${webms.length} feature(s) → ${OUT}`);
}

main().catch((err) => {
  console.error(err?.stderr ?? err);
  process.exit(1);
});
