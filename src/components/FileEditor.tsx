import { useEffect, useRef, useState } from "react";

import { readTextFile, writeTextFile } from "../lib/fs";

interface Props {
  path: string;
  onClose: () => void;
}

// Minimal in-app editor: load a file, edit in a monospace textarea, save to
// disk (Cmd/Ctrl+S). Warns before closing with unsaved changes.
export function FileEditor({ path, onClose }: Props) {
  const [content, setContent] = useState<string | null>(null);
  const [original, setOriginal] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);

  const name = path.split("/").filter(Boolean).pop() ?? path;
  const dirty = content !== null && content !== original;

  useEffect(() => {
    let cancelled = false;
    setContent(null);
    setError(null);
    readTextFile(path)
      .then((c) => {
        if (cancelled) return;
        setContent(c);
        setOriginal(c);
      })
      .catch((e) => !cancelled && setError(String(e)));
    return () => {
      cancelled = true;
    };
  }, [path]);

  async function save() {
    if (content === null || saving) return;
    setSaving(true);
    setError(null);
    try {
      await writeTextFile(path, content);
      setOriginal(content);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  }

  function tryClose() {
    if (dirty && !window.confirm("Niet-opgeslagen wijzigingen weggooien?")) return;
    onClose();
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === "s") {
        e.preventDefault();
        void save();
      } else if (e.key === "Escape") {
        tryClose();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [content, original, saving]);

  function onTextKey(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Tab") {
      e.preventDefault();
      const ta = e.currentTarget;
      const { selectionStart: s, selectionEnd: en, value } = ta;
      const next = value.slice(0, s) + "  " + value.slice(en);
      setContent(next);
      requestAnimationFrame(() => {
        ta.selectionStart = ta.selectionEnd = s + 2;
      });
    }
  }

  return (
    <div className="modal-backdrop" onClick={tryClose}>
      <div
        className="file-editor"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="file-editor__header">
          <span className="file-editor__name">
            {name}
            {dirty && <span className="file-editor__dirty" title="Niet opgeslagen" />}
          </span>
          <span className="file-editor__path">{path}</span>
          <div className="file-editor__spacer" />
          <button
            type="button"
            className="btn btn--cta btn--small"
            onClick={() => void save()}
            disabled={!dirty || saving}
          >
            {saving ? "Opslaan…" : "Opslaan"}
          </button>
          <button
            type="button"
            className="modal__close"
            title="Sluiten (Esc)"
            onClick={tryClose}
          >
            ×
          </button>
        </div>
        {error && <div className="modal__error">{error}</div>}
        {content === null && !error ? (
          <div className="file-editor__loading">Laden…</div>
        ) : (
          <textarea
            ref={taRef}
            className="file-editor__textarea"
            value={content ?? ""}
            spellCheck={false}
            onChange={(e) => setContent(e.target.value)}
            onKeyDown={onTextKey}
          />
        )}
      </div>
    </div>
  );
}
