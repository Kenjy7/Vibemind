import { useEffect, useState } from "react";

import { useStore } from "../store";
import { readDir, registerFsRoots, type FsEntry } from "../lib/fs";

interface Props {
  onOpenFile: (path: string) => void;
  activePath: string | null;
}

// Browse the active workspace's project folder. Folders load their children
// lazily on expand, so huge trees (node_modules) stay cheap.
export function FileExplorer({ onOpenFile, activePath }: Props) {
  const workspace = useStore((s) =>
    s.workspaces.find((w) => w.id === s.activeWorkspaceId)
  );
  const cwd = workspace?.cwd ?? "";
  const [roots, setRoots] = useState<FsEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (!cwd) {
      setRoots(null);
      return;
    }
    let cancelled = false;
    setRoots(null);
    setError(null);
    // Registreer de cwd als toegestane root vóór de eerste read, anders weigert
    // de backend het pad (race met de globale registratie in App).
    registerFsRoots([cwd])
      .then(() => readDir(cwd))
      .then((r) => !cancelled && setRoots(r))
      .catch((e) => !cancelled && setError(String(e)));
    return () => {
      cancelled = true;
    };
  }, [cwd, nonce]);

  return (
    <div className="file-explorer">
      <div className="file-explorer__header">
        <span className="file-explorer__title">Bestanden</span>
        <button
          type="button"
          className="file-explorer__refresh"
          title="Verversen"
          disabled={!cwd}
          onClick={() => setNonce((n) => n + 1)}
        >
          ↻
        </button>
      </div>
      <div className="file-explorer__body">
        {!cwd && (
          <div className="file-explorer__empty">
            Koppel een projectmap aan deze workspace om de bestanden te zien.
          </div>
        )}
        {cwd && error && (
          <div className="file-explorer__empty">Kon map niet lezen: {error}</div>
        )}
        {cwd && !error && roots === null && (
          <div className="file-explorer__empty">Laden…</div>
        )}
        {roots?.map((e) => (
          <Node
            key={e.path}
            entry={e}
            depth={0}
            onOpenFile={onOpenFile}
            activePath={activePath}
          />
        ))}
      </div>
    </div>
  );
}

interface NodeProps {
  entry: FsEntry;
  depth: number;
  onOpenFile: (path: string) => void;
  activePath: string | null;
}

function Node({ entry, depth, onOpenFile, activePath }: NodeProps) {
  const [open, setOpen] = useState(false);
  const [children, setChildren] = useState<FsEntry[] | null>(null);
  const [loading, setLoading] = useState(false);

  async function toggle() {
    if (!entry.isDir) {
      onOpenFile(entry.path);
      return;
    }
    if (!open && children === null) {
      setLoading(true);
      try {
        setChildren(await readDir(entry.path));
      } catch {
        setChildren([]);
      }
      setLoading(false);
    }
    setOpen((o) => !o);
  }

  const active = activePath === entry.path;

  return (
    <div>
      <button
        type="button"
        className={`file-node ${active ? "file-node--active" : ""}`}
        style={{ paddingLeft: 8 + depth * 12 }}
        onClick={toggle}
        title={entry.name}
      >
        <span className="file-node__icon">
          {entry.isDir ? (open ? "▾" : "▸") : ""}
        </span>
        <span className={`file-node__name ${entry.isDir ? "file-node__name--dir" : ""}`}>
          {entry.name}
        </span>
        {loading && <span className="file-node__loading">…</span>}
      </button>
      {open &&
        children?.map((c) => (
          <Node
            key={c.path}
            entry={c}
            depth={depth + 1}
            onOpenFile={onOpenFile}
            activePath={activePath}
          />
        ))}
    </div>
  );
}
