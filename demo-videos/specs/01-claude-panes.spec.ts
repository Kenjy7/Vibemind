import { test } from "@playwright/test";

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

// Video 1 — Meerdere Claude-agents tegelijk (multi-pane).
test("claude-panes & multi-pane", async ({ browser }) => {
  test.setTimeout(120_000);
  await recordFeature(browser, "01-claude-panes", async (page) => {
    await beat(page, 700);
    await caption(page, "Vibemind — meerdere AI-agents tegelijk aan het werk");
    await beat(page, 3000);

    await caption(page, "Elke pane is een eigen Claude Code-sessie");
    await zoomToSel(page, ".pane", 1.5); // inzoomen op de live transcript
    await beat(page, 2400);
    await zoomOut(page);
    await beat(page, 500);

    await caption(page, "Open een nieuwe agent met één toets");
    await clickSel(page, ".pane");
    await pressKey(page, "Meta+t", "⌘ T");
    await beat(page, 3000);

    await caption(page, "Drie agents parallel — geen wachten op elkaar");
    await beat(page, 3200);

    await caption(page, "Spring tussen agents");
    await pressKey(page, "Meta+]", "⌘ ]");
    await beat(page, 1500);
    await pressKey(page, "Meta+]", "⌘ ]");
    await beat(page, 1700);

    await hideCaption(page);
    await beat(page, 2200);
  });
});
