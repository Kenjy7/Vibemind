import { test } from "@playwright/test";

import {
  recordFeature,
  caption,
  hideCaption,
  beat,
  clickSel,
  moveToSel,
  pressKey,
  zoomToSel,
  zoomOut,
} from "../lib/helpers";

// Video 2 — Skills-bibliotheek: herbruikbare prompts injecteren.
test("skills-bibliotheek", async ({ browser }) => {
  test.setTimeout(120_000);
  await recordFeature(browser, "02-skills", async (page) => {
    await beat(page, 700);
    await caption(page, "Skills — herbruikbare prompts voor je agents");
    await zoomToSel(page, ".skills-panel", 1.35); // de bibliotheek uitlichten
    await beat(page, 2400);
    await zoomOut(page);
    await beat(page, 500);

    await caption(page, "Een hele bibliotheek, klaar voor gebruik");
    await moveToSel(page, ".skills-panel__search");
    await beat(page, 1800);

    // Focus eerst een agent zodat de injectie een doel heeft.
    await clickSel(page, ".pane");
    await beat(page, 500);

    await caption(page, "Zoek een skill en injecteer ze");
    await pressKey(page, "Meta+p", "⌘ P");
    await beat(page, 900);
    await page.keyboard.type("review", { delay: 115 });
    await beat(page, 1400);

    await caption(page, "Enter stuurt de prompt naar de actieve agent");
    await beat(page, 1400);
    await page.keyboard.press("Enter");
    await beat(page, 900);

    await caption(page, "De agent pikt de skill meteen op");
    await zoomToSel(page, "[data-pane-id]", 1.5); // toon de geïnjecteerde prompt
    await beat(page, 3000);
    await zoomOut(page);

    await hideCaption(page);
    await beat(page, 1300);
  });
});
