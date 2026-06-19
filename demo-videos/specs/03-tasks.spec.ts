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

// Sleep een kanban-kaart naar een andere kolom (dnd-kit met activation-distance).
async function dragCard(page: Page, titleText: string, toColIndex: number): Promise<void> {
  const card = page.locator(".task-card", { hasText: titleText }).first();
  const col = page.locator(".task-col").nth(toColIndex);
  const cb = await card.boundingBox();
  const tb = await col.boundingBox();
  if (!cb || !tb) throw new Error("kaart of kolom niet gevonden");
  const sx = cb.x + cb.width / 2;
  const sy = cb.y + cb.height / 2;
  const tx = tb.x + tb.width / 2;
  const ty = tb.y + 110;
  await page.mouse.move(sx, sy, { steps: 12 });
  await page.mouse.down();
  await page.mouse.move(sx + 12, sy + 8, { steps: 6 }); // overschrijd activation-distance
  await page.mouse.move(tx, ty, { steps: 34 });
  await page.waitForTimeout(280);
  await page.mouse.up();
}

// Video 3 — Taken / Kanban.
test("taken & kanban", async ({ browser }) => {
  test.setTimeout(120_000);
  await recordFeature(browser, "03-tasks", async (page) => {
    await beat(page, 700);
    await caption(page, "Taken — een kanban-bord naast je agents");
    await pressKey(page, "Meta+j", "⌘ J");
    await beat(page, 2400);

    await caption(page, "Maak een nieuwe taak aan");
    await zoomToSel(page, ".task-drawer .btn--cta", 1.5); // het '+ New task'-knopje uitlichten
    await clickSel(page, ".task-drawer .btn--cta");
    await beat(page, 700);
    await zoomOut(page);

    await page.locator(".field__input").first().click();
    await page.keyboard.type("Add 2FA to login", { delay: 58 });
    await beat(page, 400);
    await page.locator(".field__input--mono").click();
    await page.keyboard.type("Add TOTP-based two-factor auth to the login flow.", {
      delay: 22,
    });
    await beat(page, 600);

    await caption(page, "Wijs ze toe aan een teamlid");
    await page.locator("select.field__input").first().selectOption({ label: "Lina" });
    await beat(page, 1100);

    await clickSel(page, ".modal .btn--primary");
    await beat(page, 1600);

    await caption(page, "Sleep een kaart om de status te wijzigen");
    await beat(page, 800);
    await dragCard(page, "Add 2FA to login", 1);
    await beat(page, 2200);

    await caption(page, "Of sleep een taak op een agent — ze begint meteen");
    await beat(page, 2800);

    await hideCaption(page);
    await beat(page, 1300);
  });
});
