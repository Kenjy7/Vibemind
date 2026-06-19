import { test } from "@playwright/test";

import {
  recordFeature,
  caption,
  hideCaption,
  beat,
  pressKey,
  zoomToSel,
  zoomOut,
} from "../lib/helpers";

// Video 4 — Workspaces & power-user shortcuts.
test("workspaces & shortcuts", async ({ browser }) => {
  test.setTimeout(120_000);
  await recordFeature(browser, "04-workspaces-shortcuts", async (page) => {
    await beat(page, 700);
    await caption(page, "Workspaces — één venster, al je projecten");
    await zoomToSel(page, ".sidebar", 1.4);
    await beat(page, 2200);
    await zoomOut(page);
    await beat(page, 400);

    await caption(page, "Wissel van project met de cijfertoetsen");
    await pressKey(page, "Meta+2", "⌘ 2");
    await beat(page, 1800);
    await pressKey(page, "Meta+3", "⌘ 3");
    await beat(page, 1600);
    await pressKey(page, "Meta+1", "⌘ 1");
    await beat(page, 1800);

    await caption(page, "Een nieuwe agent spawnen");
    await pressKey(page, "Meta+t", "⌘ T");
    await beat(page, 2300);

    await caption(page, "Focus wisselen tussen agents");
    await pressKey(page, "Meta+]", "⌘ ]");
    await beat(page, 1300);
    await pressKey(page, "Meta+[", "⌘ [");
    await beat(page, 1300);

    await caption(page, "Een pane sluiten");
    await pressKey(page, "Meta+w", "⌘ W");
    await beat(page, 1700);

    await caption(page, "Takenbord openen");
    await pressKey(page, "Meta+j", "⌘ J");
    await beat(page, 2300);

    await hideCaption(page);
    await beat(page, 1200);
  });
});
