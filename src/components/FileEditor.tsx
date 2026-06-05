import { useEffect, useState } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { keymap } from "@codemirror/view";
import { indentWithTab } from "@codemirror/commands";
import { oneDark } from "@codemirror/theme-one-dark";
import { javascript } from "@codemirror/lang-javascript";
import { css } from "@codemirror/lang-css";
import { html } from "@codemirror/lang-html";
import { json } from "@codemirror/lang-json";
import { markdown } from "@codemirror/lang-markdown";
import { rust } from "@codemirror/lang-rust";
import { python } from "@codemirror/lang-python";
import { sql } from "@codemirror/lang-sql";

import { readTextFile, writeTextFile } from "../lib/fs";

interface Props {
  path: string;
  onClose: () => void;
}

// Pick a CodeMirror language extension from the file extension.
function langFor(name: string) {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  switch (ext) {
    case "js":
    case "jsx":
    case "mjs":
    case "cjs":
      return [javascript({ jsx: true })];
    case "ts":
      return [javascript({ typescript: true })];
    case "tsx":
      return [javascript({ jsx: true, typescript: true })];
    case "css":
      return [css()];
    case "html":
    case "htm":
      return [html()];
    case "json":
      return [json()];
    case "md":
    case "markdown":
      return [markdown()];
    case "rs":
      return [rust()];
    case "py":
      return [python()];
    case "sql":
      return [sql()];
    default:
      return [];
  }
}

// In-app editor with CodeMirror syntax highlighting. Loads a file, edits it,
// saves to disk (Cmd/Ctrl+S). Warns before closing with unsaved changes.
export function FileEditor({ path, onClose }: Props) {
  const [content, setContent] = useState<string | null>(null);
  const [original, setOriginal] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const name = path.split("/").filter(Boolean).pop() ?? path;
  const dirty = content !== null && content !== original;
  const isLight = document.documentElement.dataset.theme === "light";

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

  return (
    <div className="modal-backdrop" onClick={tryClose}>
      <div className="file-editor" onClick={(e) => e.stopPropagation()}>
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
          <CodeMirror
            className="file-editor__cm"
            value={content ?? ""}
            height="100%"
            theme={isLight ? "light" : oneDark}
            extensions={[keymap.of([indentWithTab]), ...langFor(name)]}
            onChange={(v) => setContent(v)}
            basicSetup={{ tabSize: 2 }}
          />
        )}
      </div>
    </div>
  );
}
