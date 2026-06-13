import { useEffect } from "react";

import { useAuthStore } from "../store/auth";

// Abonnement & facturatie. Vandaag bestaat er alleen het code-systeem
// (beta/trial/license via app_access); deze sectie toont dat als een "plan"
// zodat de UI al klopt wanneer betaalde abonnementen erbij komen. Een echt
// abonnement (Stripe e.d.) vult straks dezelfde velden: plannaam, prijs,
// vernieuwingsdatum en betalingsgeschiedenis.

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString("nl-BE", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function daysLeft(iso: string): number {
  return Math.max(
    0,
    Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000)
  );
}

type PlanKind = "trial" | "license" | "beta" | "expired" | "none";

export function BillingSection() {
  const hasAccess = useAuthStore((s) => s.hasAccess);
  const accessType = useAuthStore((s) => s.accessType);
  const accessExpiresAt = useAuthStore((s) => s.accessExpiresAt);
  const accessGrantedAt = useAuthStore((s) => s.accessGrantedAt);
  const refreshAccess = useAuthStore((s) => s.refreshAccess);

  // Vers ophalen bij openen, zodat een net-verlopen trial of net-ingewisselde
  // code meteen correct staat.
  useEffect(() => {
    void refreshAccess();
  }, [refreshAccess]);

  const kind: PlanKind = !hasAccess
    ? accessExpiresAt
      ? "expired"
      : "none"
    : accessExpiresAt
      ? "trial"
      : accessType === "license"
        ? "license"
        : "beta";

  const planName = {
    trial: "Gratis testversie",
    license: "Licentie",
    beta: "Beta-toegang",
    expired: "Gratis testversie",
    none: "Geen actief plan",
  }[kind];

  const badge =
    kind === "expired" ? (
      <span className="settings__badge settings__badge--danger">Verlopen</span>
    ) : kind === "none" ? (
      <span className="settings__badge settings__badge--muted">Inactief</span>
    ) : (
      <span className="settings__badge">Actief</span>
    );

  return (
    <>
      <h3 className="settings__section-title">Abonnement</h3>
      <p className="settings__section-sub">
        Bekijk je huidige plan, de vervaldatum en je betalingen.
      </p>

      <div className="settings__group-label">Huidig plan</div>
      <div className="billing-plan">
        <div className="billing-plan__head">
          <span className="billing-plan__name">{planName}</span>
          {badge}
        </div>
        <div className="billing-plan__price">
          € 0,00 <small>/ maand</small>
        </div>

        <div className="settings__kv">
          <span className="settings__kv-key">Geactiveerd op</span>
          <span className="settings__kv-value">
            {accessGrantedAt ? fmtDate(accessGrantedAt) : "—"}
          </span>
        </div>
        {kind === "trial" && accessExpiresAt && (
          <>
            <div className="settings__kv">
              <span className="settings__kv-key">Verloopt op</span>
              <span className="settings__kv-value">
                {fmtDate(accessExpiresAt)}
              </span>
            </div>
            <div className="settings__kv">
              <span className="settings__kv-key">Resterend</span>
              <span className="settings__kv-value">
                {daysLeft(accessExpiresAt)}{" "}
                {daysLeft(accessExpiresAt) === 1 ? "dag" : "dagen"}
              </span>
            </div>
          </>
        )}
        {kind === "expired" && accessExpiresAt && (
          <div className="settings__kv">
            <span className="settings__kv-key">Verlopen op</span>
            <span className="settings__kv-value">
              {fmtDate(accessExpiresAt)}
            </span>
          </div>
        )}
        {(kind === "license" || kind === "beta") && (
          <div className="settings__kv">
            <span className="settings__kv-key">Vernieuwt op</span>
            <span className="settings__kv-value">
              Niet van toepassing — permanente toegang
            </span>
          </div>
        )}
        <div className="settings__kv">
          <span className="settings__kv-key">Betaalmethode</span>
          <span className="settings__kv-value">Geen — niet vereist</span>
        </div>
      </div>

      <div className="settings__notice">
        {kind === "expired" || kind === "none" ? (
          <>
            Je hebt momenteel geen actieve toegang. Wissel een toegangscode in
            via het toegangsscherm om verder te werken.
          </>
        ) : (
          <>
            Je gebruikt Vibemind momenteel gratis — er wordt niets
            aangerekend. Zodra betaalde abonnementen beschikbaar zijn, zie je
            hier je plan, de vernieuwingsdatum en je facturen.
          </>
        )}
      </div>

      <div className="settings__group-label">Betalingsgeschiedenis</div>
      <div className="billing-empty">
        <span className="billing-empty__icon">🧾</span>
        <span>Nog geen betalingen — je hebt niets betaald.</span>
      </div>
    </>
  );
}
