import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Browser, Page } from "@playwright/test";

import { demoOverlayInit } from "./overlay";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const RECORD_DIR = path.resolve(__dirname, "..", "recordings");
export const DEMO_URL = "http://localhost:1420/?demo=1";
const SIZE = { width: 1920, height: 1080 };

// Neem één feature op: eigen browser-context met video, overlay geïnjecteerd,
// app geladen in demo-modus. Na afloop hernoemen we de opname naar
// recordings/<name>.webm zodat render.mjs ze deterministisch terugvindt.
export async function recordFeature(
  browser: Browser,
  name: string,
  fn: (page: Page) => Promise<void>
): Promise<void> {
  fs.mkdirSync(RECORD_DIR, { recursive: true });
  const context = await browser.newContext({
    viewport: SIZE,
    deviceScaleFactor: 1,
    recordVideo: { dir: RECORD_DIR, size: SIZE },
  });
  const page = await context.newPage();
  await page.addInitScript(demoOverlayInit);
  await page.goto(DEMO_URL);
  await waitForApp(page);
  try {
    await fn(page);
  } finally {
    await context.close();
    const video = page.video();
    if (video) {
      const src = await video.path();
      const dest = path.join(RECORD_DIR, `${name}.webm`);
      await fs.promises.rm(dest, { force: true });
      await fs.promises.rename(src, dest);
    }
  }
}

export async function waitForApp(page: Page): Promise<void> {
  // App is ingelogd + gehydrateerd → panes verschijnen, xterm mount.
  await page.locator(".pane").first().waitFor({ state: "visible", timeout: 30_000 });
  await page.locator(".xterm").first().waitFor({ state: "visible", timeout: 30_000 });
  await page.waitForTimeout(1400);
}

// ── Onderschriften ──────────────────────────────────────────────────────────
export async function caption(page: Page, text: string): Promise<void> {
  await page.evaluate(
    (t) => (window as unknown as { __demoCaption: (s: string) => void }).__demoCaption(t),
    text
  );
}
export async function hideCaption(page: Page): Promise<void> {
  await page.evaluate(() =>
    (window as unknown as { __demoCaptionHide: () => void }).__demoCaptionHide()
  );
}

export async function beat(page: Page, ms: number): Promise<void> {
  await page.waitForTimeout(ms);
}

// ── Cursor-gestuurde interactie ─────────────────────────────────────────────
export async function moveTo(page: Page, x: number, y: number, steps = 26): Promise<void> {
  await page.mouse.move(x, y, { steps });
}

async function centerOf(page: Page, selector: string): Promise<{ x: number; y: number }> {
  const box = await page.locator(selector).first().boundingBox();
  if (!box) throw new Error(`geen boundingBox voor selector: ${selector}`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

export async function moveToSel(page: Page, selector: string): Promise<void> {
  const { x, y } = await centerOf(page, selector);
  await moveTo(page, x, y);
}

// Beweeg de cursor zichtbaar naar het element en klik (down/up → ripple + echte
// click-events op die positie).
export async function clickSel(page: Page, selector: string): Promise<void> {
  const { x, y } = await centerOf(page, selector);
  await moveTo(page, x, y);
  await page.waitForTimeout(160);
  await page.mouse.down();
  await page.waitForTimeout(70);
  await page.mouse.up();
}

export async function press(page: Page, key: string): Promise<void> {
  await page.keyboard.press(key);
}

// Beweeg de cursor naar het midden van het scherm (neutrale rustpositie).
export async function rest(page: Page): Promise<void> {
  await moveTo(page, 960, 620);
}

// ── Toets-badge ─────────────────────────────────────────────────────────────
export async function keychip(page: Page, label: string): Promise<void> {
  await page.evaluate(
    (l) => (window as unknown as { __demoKey: (s: string) => void }).__demoKey(l),
    label
  );
}

// Flits de shortcut-badge en voer de toetsaanslag uit.
export async function pressKey(
  page: Page,
  key: string,
  label: string
): Promise<void> {
  await keychip(page, label);
  await page.waitForTimeout(260);
  await page.keyboard.press(key);
}

// ── Inzoomen (nadruk op kleine knoppen) ─────────────────────────────────────
async function zoomAt(page: Page, x: number, y: number, scale: number): Promise<void> {
  await page.evaluate(
    ([zx, zy, s]) =>
      (window as unknown as { __demoZoom: (a: number, b: number, c: number) => void }).__demoZoom(
        zx as number,
        zy as number,
        s as number
      ),
    [x, y, scale] as const
  );
}

// Zoom in op het midden van een element (verwacht huidige schaal = 1, dus altijd
// paren met zoomOut). Beweegt eerst de cursor erheen voor een natuurlijke focus.
export async function zoomToSel(page: Page, selector: string, scale = 1.5): Promise<void> {
  const { x, y } = await centerOf(page, selector);
  await moveTo(page, x, y);
  await page.waitForTimeout(140);
  await zoomAt(page, x, y, scale);
  await page.waitForTimeout(620); // wacht op de zoom-transition
}

// Zoom in op een willekeurig punt (viewport-coördinaten).
export async function zoomToPoint(page: Page, x: number, y: number, scale = 1.5): Promise<void> {
  await zoomAt(page, x, y, scale);
  await page.waitForTimeout(620);
}

export async function zoomOut(page: Page): Promise<void> {
  await zoomAt(page, 960, 540, 1);
  await page.waitForTimeout(620);
}
