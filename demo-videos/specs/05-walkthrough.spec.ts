import { test, type Page } from "@playwright/test";

import {
  recordFeature,
  caption,
  hideCaption,
  beat,
  clickSel,
  pressKey,
  zoomToSel,
  zoomOut,
} from "../lib/helpers";

async function dragCard(page: Page, titleText: string, toColIndex: number): Promise<void> {
  const card = page.locator(".task-card", { hasText: titleText }).first();
  const col = page.locator(".task-col").nth(toColIndex);
  const cb = await card.boundingBox();
  const tb = await col.boundingBox();
  if (!cb || !tb) throw new Error("kaart of kolom niet gevonden");
  const sx = cb.x + cb.width / 2;
  const sy = cb.y + cb.height / 2;
  await page.mouse.move(sx, sy, { steps: 12 });
  await page.mouse.down();
  await page.mouse.move(sx + 12, sy + 8, { steps: 6 });
  await page.mouse.move(tb.x + tb.width / 2, tb.y + 110, { steps: 34 });
  await page.waitForTimeout(280);
  await page.mouse.up();
}

// Video 5 — Volledige walkthrough: alle features in één doorloop.
test("volledige walkthrough", async ({ browser }) => {
  test.setTimeout(180_000);
  await recordFeature(browser, "05-walkthrough", async (page) => {
    // ── Intro ────────────────────────────────────────────────────────────
    await beat(page, 600);
    await caption(page, "Vibemind\nJouw AI-agents, één werkplek");
    await beat(page, 3200);

    // ── 1. Multi-pane ────────────────────────────────────────────────────
    await caption(page, "Laat meerdere Claude-agents parallel werken");
    await zoomToSel(page, ".pane", 1.5);
    await beat(page, 2300);
    await zoomOut(page);
    await beat(page, 500);

    // ── 2. Nieuwe agent ──────────────────────────────────────────────────
    await caption(page, "Een nieuwe agent met één toets");
    await clickSel(page, ".pane");
    await pressKey(page, "Meta+t", "⌘ T");
    await beat(page, 2800);

    // ── 3. Skills ────────────────────────────────────────────────────────
    await caption(page, "Injecteer een herbruikbare skill");
    await clickSel(page, ".pane");
    await pressKey(page, "Meta+p", "⌘ P");
    await beat(page, 800);
    await page.keyboard.type("review", { delay: 110 });
    await beat(page, 1200);
    await page.keyboard.press("Enter");
    await beat(page, 700);
    await caption(page, "De agent gaat meteen aan de slag");
    await zoomToSel(page, "[data-pane-id]", 1.5);
    await beat(page, 2600);
    await zoomOut(page);
    await beat(page, 500);

    // ── 4. Taken / Kanban ────────────────────────────────────────────────
    await caption(page, "Plan het werk op een kanban-bord");
    await pressKey(page, "Meta+j", "⌘ J");
    await beat(page, 2200);
    await caption(page, "Sleep een taak naar de volgende kolom");
    await beat(page, 700);
    await dragCard(page, "Dark mode toggle", 1);
    await beat(page, 2200);
    await pressKey(page, "Meta+j", "⌘ J"); // sluit het takenbord weer
    await beat(page, 1000);

    // ── 5. Workspaces ────────────────────────────────────────────────────
    await caption(page, "Schakel tussen al je projecten");
    await pressKey(page, "Meta+2", "⌘ 2");
    await beat(page, 1700);
    await pressKey(page, "Meta+3", "⌘ 3");
    await beat(page, 1600);
    await pressKey(page, "Meta+1", "⌘ 1");
    await beat(page, 1700);

    // ── Outro ────────────────────────────────────────────────────────────
    await caption(page, "Vibemind — begin vandaag");
    await beat(page, 3400);
    await hideCaption(page);
    await beat(page, 1200);
  });
});
