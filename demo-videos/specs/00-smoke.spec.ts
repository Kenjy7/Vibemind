import { test, expect } from "@playwright/test";

import { DEMO_URL } from "../lib/helpers";
import { demoOverlayInit } from "../lib/overlay";

// Rookproef: valideert dat de demo-harness boot (ingelogd, geseed, panes met
// gescripte output) zonder de echte Tauri-backend. Geen video — enkel asserts +
// een screenshot ter controle.
test("demo-modus boot: ingelogd, panes streamen, kanban gevuld", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));

  await page.addInitScript(demoOverlayInit);
  await page.goto(DEMO_URL);

  // Niet op het login-scherm blijven hangen.
  await expect(page.locator(".login-screen")).toHaveCount(0);

  // Twee Claude-panes uit de seed.
  await expect(page.locator(".pane")).toHaveCount(2, { timeout: 30_000 });
  await page.locator(".xterm").first().waitFor({ state: "visible", timeout: 30_000 });

  // Gescripte output stroomt binnen (xterm rendert tekstregels).
  await page.waitForTimeout(3500);
  const paneText = await page.locator(".pane").first().innerText();
  expect(paneText).toContain("Claude Code");

  // Workspaces in de sidebar.
  await expect(page.locator(".ws-row")).toHaveCount(3);

  // Kanban met taken (open de drawer met Cmd+J).
  await page.keyboard.press("Meta+j");
  await expect(page.locator(".task-drawer")).toBeVisible();
  await expect(page.locator(".task-card").first()).toBeVisible();

  // Cursor- en caption-overlay aanwezig.
  await expect(page.locator("#demo-cursor")).toHaveCount(1);

  await page.screenshot({ path: "recordings/_smoke.png", fullPage: false });

  expect(errors, `pageerrors: ${errors.join("\n")}`).toEqual([]);
});
