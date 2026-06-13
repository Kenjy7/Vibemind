import { useEffect, useState } from "react";

import { PROVIDERS, type Account } from "../lib/accounts";
import { subscribeLimits, type LimitEvent } from "../lib/limitDetector";
import { isLimited, markLimited } from "../lib/limitedAccounts";
import { notifyAccountSwitched, notifyLimitReached } from "../lib/notify";
import { useAccountsStore } from "../store/accounts";
import { usePrefsStore } from "../store/prefs";
import { useStore } from "../store";

// Reageert op usage-limit-meldingen van de limit-detector, volgens de
// limiet-modus in de prefs (instelbaar onder API-keys & accounts):
//  - "off":  volledig negeren.
//  - "ask":  toast met wissel-knop (het oude LimitToast-gedrag).
//  - "auto": zelf naar het volgende beschikbare account wisselen, de pane
//            herstarten en een bevestigings-toast met "Ongedaan maken" tonen.
// Een login-account dat nog nooit ingelogd was kan na auto-wissel in een
// interactieve /login belanden — de toast maakt dat zichtbaar en omkeerbaar.

const SWITCHED_DISMISS_MS = 12_000;

interface Props {
  onOpenSettings: () => void;
}

type Toast =
  | { kind: "ask"; event: LimitEvent }
  | { kind: "switched"; event: LimitEvent; from: Account; to: Account };

export function LimitController({ onOpenSettings }: Props) {
  const [toast, setToast] = useState<Toast | null>(null);
  const accounts = useAccountsStore((s) => s.accounts);
  const panes = useStore((s) => s.panes);
  const respawnPane = useStore((s) => s.respawnPane);
  const setActive = useAccountsStore((s) => s.setActive);

  useEffect(
    () =>
      subscribeLimits((event) => {
        void (async () => {
          // Modus op het moment van het event lezen, zodat een wijziging in
          // de instellingen direct telt.
          const mode = usePrefsStore.getState().limitMode;
          if (mode === "off") return;

          // Verse metadata zodat de wissel-logica het juiste account ziet.
          await useAccountsStore.getState().refresh();
          const accs = useAccountsStore.getState().accounts;
          const current =
            accs.find((a) => a.provider === event.provider && a.active) ??
            null;
          // Ook in "ask" markeren: zo kiest een latere auto-wissel nooit een
          // account dat net zelf tegen de limiet liep.
          if (current) markLimited(current.id);

          const pane =
            useStore.getState().panes.find((p) => p.id === event.paneId) ??
            null;
          const providerLabel = PROVIDERS[event.provider].label;

          if (mode === "ask") {
            setToast({ kind: "ask", event });
            if (!document.hasFocus()) {
              void notifyLimitReached(providerLabel, pane?.title ?? null);
            }
            return;
          }

          // Automatisch wisselen.
          const next =
            accs.find(
              (a) =>
                a.provider === event.provider &&
                !a.active &&
                !isLimited(a.id) &&
                (a.kind === "login" || a.hasKey)
            ) ?? null;
          if (!next || !current) {
            setToast({ kind: "ask", event });
            if (!document.hasFocus()) {
              void notifyLimitReached(providerLabel, pane?.title ?? null);
            }
            return;
          }
          try {
            await useAccountsStore.getState().setActive(next.id);
          } catch (err) {
            console.error("auto account switch failed", err);
            setToast({ kind: "ask", event });
            return;
          }
          if (pane && !pane.exited) {
            useStore.getState().respawnPane(pane.id, pane.command);
          }
          setToast({ kind: "switched", event, from: current, to: next });
          if (!document.hasFocus()) {
            void notifyAccountSwitched(providerLabel, next.label);
          }
        })();
      }),
    []
  );

  // De bevestigings-toast verdwijnt vanzelf; de vraag-toast blijft staan.
  useEffect(() => {
    if (toast?.kind !== "switched") return;
    const t = setTimeout(() => setToast(null), SWITCHED_DISMISS_MS);
    return () => clearTimeout(t);
  }, [toast]);

  if (!toast) return null;

  const pane = panes.find((p) => p.id === toast.event.paneId) ?? null;
  const providerLabel = PROVIDERS[toast.event.provider].label;

  if (toast.kind === "switched") {
    const { from, to } = toast;
    async function undoSwitch() {
      try {
        await setActive(from.id);
        if (pane && !pane.exited) {
          respawnPane(pane.id, pane.command);
        }
      } catch (err) {
        console.error("undo account switch failed", err);
      }
      setToast(null);
    }
    return (
      <div className="update-banner update-banner--limit" role="status">
        <span className="update-banner__dot" />
        <span className="update-banner__text">
          Limiet bereikt voor {providerLabel} — gewisseld naar “{to.label}”
          {pane ? (
            <span className="update-banner__detail">
              , pane “{pane.title}” herstart
            </span>
          ) : null}
          .
        </span>
        <button
          type="button"
          className="btn btn--ghost btn--small"
          onClick={() => void undoSwitch()}
        >
          Ongedaan maken
        </button>
        <button
          type="button"
          className="btn btn--ghost btn--small"
          onClick={() => {
            setToast(null);
            onOpenSettings();
          }}
        >
          Accounts beheren
        </button>
        <button
          type="button"
          className="update-banner__close"
          title="Verberg"
          onClick={() => setToast(null)}
        >
          ×
        </button>
      </div>
    );
  }

  // "ask": het oude LimitToast-gedrag.
  const next =
    accounts.find(
      (a) =>
        a.provider === toast.event.provider &&
        !a.active &&
        (a.kind === "login" || a.hasKey)
    ) ?? null;

  async function switchAndRestart() {
    if (!next) return;
    try {
      await setActive(next.id);
      if (pane && !pane.exited) {
        respawnPane(pane.id, pane.command);
      }
      setToast(null);
    } catch (err) {
      console.error("account switch failed", err);
    }
  }

  return (
    <div className="update-banner update-banner--limit" role="status">
      <span className="update-banner__dot" />
      <span className="update-banner__text">
        Mogelijk gebruikslimiet bereikt voor {providerLabel}
        {pane ? (
          <span className="update-banner__detail"> in pane “{pane.title}”</span>
        ) : null}
        .
      </span>
      {next && (
        <button
          type="button"
          className="btn btn--cta btn--small"
          onClick={() => void switchAndRestart()}
        >
          Wissel naar “{next.label}”{pane && !pane.exited ? " & herstart" : ""}
        </button>
      )}
      <button
        type="button"
        className="btn btn--ghost btn--small"
        onClick={() => {
          setToast(null);
          onOpenSettings();
        }}
      >
        Accounts beheren
      </button>
      <button
        type="button"
        className="update-banner__close"
        title="Verberg"
        onClick={() => setToast(null)}
      >
        ×
      </button>
    </div>
  );
}
