import { useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";

import { useUpdateCheck } from "../lib/updateCheck";

// Notifies (desktop) that a newer version is available, with the changelog from
// version.json. The bundle can't self-update yet, so "Download" opens the site.
export function UpdateBanner() {
  const { available, version, notes, url } = useUpdateCheck();
  const [dismissed, setDismissed] = useState(false);
  const [open, setOpen] = useState(false);

  if (!available || dismissed) return null;

  return (
    <div className="update-banner" role="status">
      <span className="update-banner__dot" />
      <span className="update-banner__text">
        Nieuwe versie {version} beschikbaar
        {notes.length > 0 && (
          <button
            type="button"
            className="update-banner__more"
            onClick={() => setOpen((v) => !v)}
          >
            {open ? "verberg" : "wat is er nieuw"}
          </button>
        )}
      </span>
      <button
        type="button"
        className="btn btn--cta btn--small"
        onClick={() => void openUrl(url)}
      >
        Download
      </button>
      <button
        type="button"
        className="update-banner__close"
        title="Verberg tot volgende keer"
        onClick={() => setDismissed(true)}
      >
        ×
      </button>
      {open && notes.length > 0 && (
        <ul className="update-banner__changes">
          {notes.map((n, i) => (
            <li key={i}>{n}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
