import { useState } from "react";

import { useUpdateCheck } from "../lib/updateCheck";

// Slim banner shown when a newer deploy is live. "Herladen" pulls the new
// version; the user can dismiss it for the current session.
export function UpdateBanner() {
  const { available, latest } = useUpdateCheck();
  const [dismissed, setDismissed] = useState(false);

  if (!available || dismissed) return null;

  return (
    <div className="update-banner" role="status">
      <span className="update-banner__dot" />
      <span className="update-banner__text">
        Er is een nieuwe versie beschikbaar
        {latest?.message ? (
          <span className="update-banner__detail"> — {latest.message}</span>
        ) : null}
      </span>
      <button
        type="button"
        className="btn btn--cta btn--small"
        onClick={() => window.location.reload()}
      >
        ↻ Herladen
      </button>
      <button
        type="button"
        className="update-banner__close"
        title="Verberg tot volgende keer"
        onClick={() => setDismissed(true)}
      >
        ×
      </button>
    </div>
  );
}
