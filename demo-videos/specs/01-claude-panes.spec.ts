import { test } from "@playwright/test";

import { recordFeature, caption, hideCaption, beat, clickSel, press } from "../lib/helpers";

// Video 1 — Meerdere Claude-agents tegelijk (multi-pane).
test("claude-panes & multi-pane", async ({ browser }) => {
  test.setTimeout(120_000);
  await recordFeature(browser, "01-claude-panes", async (page) => {
    await beat(page, 700);
    await caption(page, "Vibemind — meerdere AI-agents tegelijk aan het werk");
    await beat(page, 3400);

    await caption(page, "Elke pane is een eigen Claude Code-sessie");
    await beat(page, 3400);

    await clickSel(page, ".pane");
    await beat(page, 700);

    await caption(page, "Open een nieuwe agent met  ⌘T");
    await beat(page, 1300);
    await press(page, "Meta+t");
    await beat(page, 3000);

    await caption(page, "Drie agents parallel — geen wachten op elkaar");
    await beat(page, 3400);

    await caption(page, "Spring tussen agents met  ⌘[  en  ⌘]");
    await press(page, "Meta+]");
    await beat(page, 1500);
    await press(page, "Meta+]");
    await beat(page, 1700);

    await hideCaption(page);
    await beat(page, 2600);
  });
});
