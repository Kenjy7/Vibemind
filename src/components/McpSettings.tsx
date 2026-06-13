import { useCallback, useEffect, useState } from "react";

import { invoke, isTauri } from "../lib/tauri";
import { track } from "../lib/analytics";

// Koppeling van de meegeleverde Vibemind MCP-server aan Claude Code. De echte
// logica (claude CLI vinden, registreren met de juiste CLAUDE_CONFIG_DIR)
// leeft in Rust (src-tauri/src/mcp.rs); dit is alleen de status-UI.

interface McpStatus {
  claudeFound: boolean;
  claudePath: string | null;
  binaryPath: string;
  binaryExists: boolean;
  registered: boolean;
  registeredCommand: string | null;
  stale: boolean;
}

interface McpServer {
  name: string;
  command: string;
  healthy: boolean | null;
}

export function McpSection() {
  const [status, setStatus] = useState<McpStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [servers, setServers] = useState<McpServer[] | null>(null);
  const [serversBusy, setServersBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setStatus(await invoke<McpStatus>("mcp_status"));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isTauri()) void refresh();
    else setLoading(false);
  }, [refresh]);

  async function run(cmd: "mcp_register" | "mcp_unregister") {
    setBusy(true);
    setError(null);
    try {
      await invoke(cmd);
      track(cmd === "mcp_register" ? "mcp_linked" : "mcp_unlinked");
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function loadServers() {
    setServersBusy(true);
    setError(null);
    try {
      setServers(await invoke<McpServer[]>("mcp_list_servers"));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setServersBusy(false);
    }
  }

  const manualCommand = status
    ? `claude mcp add --scope user vibemind "${status.binaryPath}"`
    : "";

  async function copyManual() {
    try {
      await navigator.clipboard.writeText(manualCommand);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard niet beschikbaar — negeren
    }
  }

  const intro = (
    <>
      <h3 className="settings__section-title">MCP-servers</h3>
      <p className="settings__section-sub">
        Vibemind levert een MCP-server mee waarmee Claude Code je taken,
        workspaces en panes kan lezen, taken kan aanmaken en aan panes kan
        toewijzen. Koppel hem één keer; daarna werkt het in elke Claude-pane.
      </p>
    </>
  );

  if (!isTauri()) {
    return (
      <>
        {intro}
        <div className="settings__notice">
          MCP-koppeling is alleen beschikbaar in de desktop-app.
        </div>
      </>
    );
  }

  if (loading || !status) {
    return (
      <>
        {intro}
        <p className="settings__key-hint">Status controleren…</p>
        {error && <div className="modal__error">{error}</div>}
      </>
    );
  }

  const badge = !status.claudeFound ? (
    <span className="settings__badge settings__badge--danger">
      CLI niet gevonden
    </span>
  ) : status.registered && status.stale ? (
    <span className="settings__badge settings__badge--danger">
      Pad verouderd
    </span>
  ) : status.registered ? (
    <span className="settings__badge">Gekoppeld</span>
  ) : (
    <span className="settings__badge settings__badge--muted">
      Niet gekoppeld
    </span>
  );

  return (
    <>
      {intro}

      <div className="settings__key">
        <div className="settings__key-head">
          Vibemind MCP-server
          <span style={{ marginLeft: "auto" }}>{badge}</span>
        </div>
        <div className="settings__kv">
          <span className="settings__kv-key">Binary</span>
          <span className="settings__kv-value settings__mono">
            {status.binaryPath}
            {!status.binaryExists && " (ontbreekt)"}
          </span>
        </div>
        {status.registered && (
          <div className="settings__kv">
            <span className="settings__kv-key">Geregistreerd als</span>
            <span className="settings__kv-value">vibemind · user-scope</span>
          </div>
        )}
        <div className="settings__key-row" style={{ marginTop: 10 }}>
          {status.claudeFound && !status.registered && (
            <button
              type="button"
              className="btn btn--cta btn--small"
              disabled={busy || !status.binaryExists}
              onClick={() => void run("mcp_register")}
            >
              {busy ? "Koppelen…" : "Koppel aan Claude Code"}
            </button>
          )}
          {status.claudeFound && status.registered && status.stale && (
            <button
              type="button"
              className="btn btn--cta btn--small"
              disabled={busy || !status.binaryExists}
              onClick={() => void run("mcp_register")}
            >
              {busy ? "Koppelen…" : "Opnieuw koppelen"}
            </button>
          )}
          {status.claudeFound && status.registered && (
            <button
              type="button"
              className="btn btn--danger btn--small"
              disabled={busy}
              onClick={() => void run("mcp_unregister")}
            >
              {busy ? "Bezig…" : "Ontkoppel"}
            </button>
          )}
        </div>
        {!status.binaryExists && (
          <p className="settings__key-hint">
            De server-binary ontbreekt. Start de app via{" "}
            <code>pnpm tauri dev</code> of installeer een release-build — die
            bundelt vibemind-mcp automatisch.
          </p>
        )}
      </div>

      {!status.claudeFound && (
        <div className="settings__notice">
          De Claude Code CLI (<code>claude</code>) is niet gevonden. Installeer
          Claude Code, of koppel handmatig met dit commando in een terminal:
        </div>
      )}
      {!status.claudeFound && (
        <div className="settings__key settings__code-row">
          <code className="settings__mono">{manualCommand}</code>
          <button
            type="button"
            className="btn btn--ghost btn--small"
            onClick={() => void copyManual()}
          >
            {copied ? "Gekopieerd ✓" : "Kopieer"}
          </button>
        </div>
      )}

      {error && <div className="modal__error">{error}</div>}

      <div className="settings__group-label">
        Alle geregistreerde MCP-servers
      </div>
      {servers === null ? (
        <button
          type="button"
          className="btn btn--ghost btn--small"
          disabled={serversBusy || !status.claudeFound}
          onClick={() => void loadServers()}
        >
          {serversBusy ? "Servers controleren…" : "Tonen"}
        </button>
      ) : servers.length === 0 ? (
        <p className="settings__key-hint">Geen MCP-servers geregistreerd.</p>
      ) : (
        servers.map((s) => (
          <div className="settings__kv" key={s.name}>
            <span className="settings__kv-key">{s.name}</span>
            <span className="settings__kv-value settings__mono">
              {s.command}
              {s.healthy === true && " ✓"}
              {s.healthy === false && " ✗"}
            </span>
          </div>
        ))
      )}
    </>
  );
}
