import { useState } from "react";

import { useUpdateCheck } from "../lib/updateCheck";

// Notifies (desktop app) that a newer version exists on GitHub, with an
// automatic "what's new" list from the commit messages. The desktop bundle
// can't self-update, so this links to GitHub rather than reloading.
export function UpdateBanner() {
  const { available, changes, url } = useUpdateCheck();
  const [dismissed, setDismissed] = useState(false);
  const [open, setOpen] = useState(false);

  if (!available || dismissed) return null;

  return (
    <div className="update-banner" role="status">
      <span className="update-banner__dot" />
      <span className="update-banner__text">
        Er is een nieuwe versie beschikbaar
        {changes.length > 0 && (
          <button
            type="button"
            className="update-banner__more"
            onClick={() => setOpen((v) => !v)}
          >
            {open ? "verberg" : `wat is er nieuw (${changes.length})`}
          </button>
        )}
      </span>
      <a
        className="btn btn--cta btn--small"
        href={url}
        target="_blank"
        rel="noreferrer"
      >
        Bekijk op GitHub
      </a>
      <button
        type="button"
        className="update-banner__close"
        title="Verberg tot volgende keer"
        onClick={() => setDismissed(true)}
      >
        ×
      </button>
      {open && changes.length > 0 && (
        <ul className="update-banner__changes">
          {changes.slice(0, 12).map((c, i) => (
            <li key={i}>{c}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
