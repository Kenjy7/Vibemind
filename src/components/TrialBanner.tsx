import { useAuthStore } from "../store/auth";

// Toont tijdens een lopende proefperiode hoeveel dagen er nog resten. Verschijnt
// alleen bij geldige trial-toegang (accessExpiresAt in de toekomst); permanente
// toegang (null) en verlopen trials tonen niets — die laatste belanden op de
// AccessGate.
export function TrialBanner() {
  const hasAccess = useAuthStore((s) => s.hasAccess);
  const accessExpiresAt = useAuthStore((s) => s.accessExpiresAt);

  if (!hasAccess || !accessExpiresAt) return null;

  const msLeft = new Date(accessExpiresAt).getTime() - Date.now();
  if (msLeft <= 0) return null;

  const daysLeft = Math.ceil(msLeft / (1000 * 60 * 60 * 24));
  const label =
    daysLeft === 1 ? "nog 1 dag" : `nog ${daysLeft} dagen`;

  return (
    <div className="update-banner" role="status">
      <span className="update-banner__dot" />
      <span className="update-banner__text">
        Proefperiode: {label}
      </span>
    </div>
  );
}
