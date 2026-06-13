// Bouwt de vibemind-mcp binary en zet hem klaar als Tauri-sidecar:
//   src-tauri/binaries/vibemind-mcp-<target-triple>[.exe]
//
// Draait als beforeDev/beforeBuild-hook (tauri.conf.json). Kip-en-ei: tauri-build
// (build.rs van dezelfde crate) eist bij het compileren dat het sidecar-bestand
// bestaat, maar de sidecar wordt door diezelfde crate gebouwd. Daarom schrijven
// we eerst een lege placeholder, bouwen dan, en kopiëren het echte artefact
// eroverheen. Met --placeholder (CI-compilecheck) stoppen we na de placeholder.

import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const srcTauri = join(root, "src-tauri");
const placeholderOnly = process.argv.includes("--placeholder");

function hostTriple() {
  const out = execFileSync("rustc", ["-vV"], { encoding: "utf8" });
  const m = out.match(/^host:\s*(\S+)/m);
  if (!m) throw new Error("kon host-triple niet bepalen uit `rustc -vV`");
  return m[1];
}

const host = hostTriple();
// Tauri zet TAURI_ENV_TARGET_TRIPLE voor hook-commando's (ook bij --target in CI).
const triple = process.env.TAURI_ENV_TARGET_TRIPLE || host;
const exe = triple.includes("windows") ? ".exe" : "";

const binDir = join(srcTauri, "binaries");
const sidecar = join(binDir, `vibemind-mcp-${triple}${exe}`);
mkdirSync(binDir, { recursive: true });

if (!existsSync(sidecar)) {
  writeFileSync(sidecar, "");
}
if (placeholderOnly) {
  console.log(`build-mcp: placeholder klaargezet (${sidecar})`);
  process.exit(0);
}

const cargoArgs = ["build", "--release", "--bin", "vibemind-mcp"];
if (triple !== host) cargoArgs.push("--target", triple);
console.log(`build-mcp: cargo ${cargoArgs.join(" ")}`);
execFileSync("cargo", cargoArgs, { cwd: srcTauri, stdio: "inherit" });

const artifact =
  triple !== host
    ? join(srcTauri, "target", triple, "release", `vibemind-mcp${exe}`)
    : join(srcTauri, "target", "release", `vibemind-mcp${exe}`);
if (!existsSync(artifact)) {
  throw new Error(`build-mcp: artefact niet gevonden: ${artifact}`);
}
copyFileSync(artifact, sidecar);
console.log(`build-mcp: sidecar klaar (${sidecar})`);
