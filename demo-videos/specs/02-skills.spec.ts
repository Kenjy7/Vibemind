import { test } from "@playwright/test";

import {
  recordFeature,
  caption,
  hideCaption,
  beat,
  clickSel,
  moveToSel,
  press,
} from "../lib/helpers";

// Video 2 — Skills-bibliotheek: herbruikbare prompts injecteren.
test("skills-bibliotheek", async ({ browser }) => {
  test.setTimeout(120_000);
  await recordFeature(browser, "02-skills", async (page) => {
    await beat(page, 700);
    await caption(page, "Skills — herbruikbare prompts voor je agents");
    await moveToSel(page, ".skills-panel__title");
    await beat(page, 3200);

    await caption(page, "Een hele bibliotheek, klaar voor gebruik");
    await moveToSel(page, ".skills-panel__search");
    await beat(page, 2600);

    // Focus eerst een agent zodat de injectie een doel heeft.
    await clickSel(page, ".pane");
    await beat(page, 600);

    await caption(page, "Zoek een skill met  ⌘P");
    await beat(page, 1100);
    await press(page, "Meta+p");
    await beat(page, 900);
    await page.keyboard.type("review", { delay: 110 });
    await beat(page, 1500);

    await caption(page, "Enter injecteert de prompt in de actieve agent");
    await beat(page, 1500);
    await press(page, "Enter");
    await beat(page, 3400);

    await caption(page, "De agent pikt de skill meteen op");
    await beat(page, 3200);

    await hideCaption(page);
    await beat(page, 1600);
  });
});
