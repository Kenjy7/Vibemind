import { test } from "@playwright/test";

import { recordFeature, caption, hideCaption, beat, moveToSel, press } from "../lib/helpers";

// Video 4 — Workspaces & power-user shortcuts.
test("workspaces & shortcuts", async ({ browser }) => {
  test.setTimeout(120_000);
  await recordFeature(browser, "04-workspaces-shortcuts", async (page) => {
    await beat(page, 700);
    await caption(page, "Workspaces — één venster, al je projecten");
    await moveToSel(page, ".sidebar__title");
    await beat(page, 2600);

    await caption(page, "Wissel van project met  ⌘1 – ⌘9");
    await beat(page, 1100);
    await press(page, "Meta+2");
    await beat(page, 1900);
    await press(page, "Meta+3");
    await beat(page, 1700);
    await press(page, "Meta+1");
    await beat(page, 1800);

    await caption(page, "Nieuwe agent:  ⌘T");
    await press(page, "Meta+t");
    await beat(page, 2400);

    await caption(page, "Focus wisselen:  ⌘[  en  ⌘]");
    await press(page, "Meta+]");
    await beat(page, 1300);
    await press(page, "Meta+[");
    await beat(page, 1300);

    await caption(page, "Pane sluiten:  ⌘W");
    await press(page, "Meta+w");
    await beat(page, 1800);

    await caption(page, "Takenbord openen:  ⌘J");
    await press(page, "Meta+j");
    await beat(page, 2400);

    await hideCaption(page);
    await beat(page, 1300);
  });
});
