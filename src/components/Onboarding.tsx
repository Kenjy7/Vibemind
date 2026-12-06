import { useEffect, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";

import { useStore } from "../store";
import { listSecretKeys, setSecret } from "../lib/secrets";

interface Props {
  onClose: () => void;
}

const KEYS: { env: string; label: string; hint: string }[] = [
  {
    env: "ANTHROPIC_API_KEY",
    label: "Anthropic API-key",
    hint: "For Claude Code agents. console.anthropic.com → API keys.",
  },
  {
    env: "OPENAI_API_KEY",
    label: "OpenAI API-key",
    hint: "For Aider and voice input. platform.openai.com → API keys.",
  },
];

// First-run guide: link a project folder, set API keys, then spawn an agent.
export function Onboarding({ onClose }: Props) {
  const workspaces = useStore((s) => s.workspaces);
  const addWorkspace = useStore((s) => s.addWorkspace);
  const hasFolder = workspaces.some((w) => w.cwd);

  const [keySet, setKeySet] = useState<Set<string>>(new Set());
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function refreshKeys() {
    try {
      setKeySet(new Set(await listSecretKeys()));
    } catch {
      /* not in Tauri / no file yet */
    }
  }
  useEffect(() => {
    void refreshKeys();
  }, []);

  async function pickFolder() {
    if (busy) return;
    setBusy(true);
    try {
      const selected = await open({
        directory: true,
        multiple: false,
        title: "Pick a project folder",
      });
      if (typeof selected === "string" && selected) {
        const name = selected.split("/").filter(Boolean).pop() ?? "Workspace";
        addWorkspace(name, selected);
      }
    } finally {
      setBusy(false);
    }
  }

  async function saveKey(env: string) {
    const value = (drafts[env] ?? "").trim();
    if (!value) return;
    await setSecret(env, value);
    setDrafts((d) => ({ ...d, [env]: "" }));
    await refreshKeys();
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="onboarding" onClick={(e) => e.stopPropagation()}>
        <div className="onboarding__header">
          <h2 className="onboarding__title">Welcome to Vibemind</h2>
          <button type="button" className="modal__close" onClick={onClose}>
            ×
          </button>
        </div>
        <p className="onboarding__sub">
          Three steps to get started with your AI agents.
        </p>

        {/* Step 1 — project folder */}
        <div className="onboarding__step">
          <span className={`onboarding__num ${hasFolder ? "onboarding__num--done" : ""}`}>
            {hasFolder ? "✓" : "1"}
          </span>
          <div className="onboarding__body">
            <div className="onboarding__step-title">Connect a project folder</div>
            <div className="onboarding__step-text">
              Pick the folder of the project your agents will work on.
            </div>
            <button
              type="button"
              className="btn btn--cta btn--small"
              onClick={pickFolder}
              disabled={busy}
            >
              {hasFolder ? "Connect another folder" : "Choose folder…"}
            </button>
          </div>
        </div>

        {/* Step 2 — API keys */}
        <div className="onboarding__step">
          <span className={`onboarding__num ${keySet.size > 0 ? "onboarding__num--done" : ""}`}>
            {keySet.size > 0 ? "✓" : "2"}
          </span>
          <div className="onboarding__body">
            <div className="onboarding__step-title">Set your API keys</div>
            <div className="onboarding__step-text">
              Install the CLI of your agent (e.g. <code>claude</code>,{" "}
              <code>aider</code>) and paste your key here. Agents pick it up right away.
            </div>
            {KEYS.map((k) => (
              <div className="onboarding__key" key={k.env}>
                <div className="onboarding__key-row">
                  <span className="onboarding__key-label">
                    {k.label}
                    {keySet.has(k.env) && (
                      <span className="onboarding__badge">set</span>
                    )}
                  </span>
                </div>
                <div className="onboarding__key-row">
                  <input
                    type="password"
                    className="field__input"
                    placeholder={keySet.has(k.env) ? "•••••• (replace)" : "sk-…"}
                    value={drafts[k.env] ?? ""}
                    onChange={(e) =>
                      setDrafts((d) => ({ ...d, [k.env]: e.target.value }))
                    }
                  />
                  <button
                    type="button"
                    className="btn btn--ghost btn--small"
                    onClick={() => void saveKey(k.env)}
                    disabled={!(drafts[k.env] ?? "").trim()}
                  >
                    Save
                  </button>
                </div>
                <div className="onboarding__hint">{k.hint}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Step 3 — spawn */}
        <div className="onboarding__step">
          <span className="onboarding__num">3</span>
          <div className="onboarding__body">
            <div className="onboarding__step-title">Start your first agent</div>
            <div className="onboarding__step-text">
              Click <strong>+ Spawn</strong> at the top right to start an agent (e.g. Claude) in your project folder. Drag a task onto a pane to hand it to the agent right away.
            </div>
          </div>
        </div>

        <div className="onboarding__footer">
          <button type="button" className="btn btn--cta" onClick={onClose}>
            Get started
          </button>
        </div>
      </div>
    </div>
  );
}
