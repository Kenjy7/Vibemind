import { useEffect, useState } from "react";

import { onSaveEvent } from "../store/persist";

type Status =
  | { kind: "idle" }
  | { kind: "saved"; at: number }
  | { kind: "error"; at: number };

export function SavedIndicator() {
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  useEffect(() => {
    return onSaveEvent((info) => {
      setStatus(
        info.ok ? { kind: "saved", at: info.at } : { kind: "error", at: info.at }
      );
    });
  }, []);

  useEffect(() => {
    if (status.kind === "idle") return;
    const t = window.setTimeout(() => setStatus({ kind: "idle" }), 2200);
    return () => window.clearTimeout(t);
  }, [status]);

  if (status.kind === "idle") {
    return <span className="saved-indicator saved-indicator--idle">●</span>;
  }
  if (status.kind === "error") {
    return (
      <span className="saved-indicator saved-indicator--error" title="Save failed">
        ⚠ Save failed
      </span>
    );
  }
  return (
    <span className="saved-indicator saved-indicator--saved" title="All changes saved">
      ● Saved
    </span>
  );
}
