import { usePrefsStore, type GateMode } from "../store/prefs";
import { useRunsStore, MAX_RUNS } from "../store/runs";
import { useConfirm } from "./ConfirmModal";
import { Switch } from "./Switch";

// Alles wat de app zelf zou kunnen doen, staat standaard op voorstellen-en-
// wachten. Zelfde drietrap en dezelfde woorden als de limiet-modus, zodat er één
// mentaal model is.

const GATE_OPTIONS: { value: GateMode; label: string }[] = [
  { value: "off", label: "Never" },
  { value: "ask", label: "Ask me" },
  { value: "auto", label: "Do it myself" },
];

export function RunSettings() {
  const prefs = usePrefsStore();
  const runCount = useRunsStore((s) => s.runs.length);
  const clearAll = useRunsStore((s) => s.clearAll);
  const confirm = useConfirm();

  return (
    <>
      <h3 className="settings__section-title">Safety net</h3>

      <div className="settings__kv">
        <span className="settings__kv-key">
          Restore point before every prompt
          <span className="settings__key-hint">
            Records the working folder in git without touching your index, HEAD or stash. Without this a run cannot be undone.
          </span>
        </span>
        <Switch
          checked={prefs.checkpointsEnabled}
          onChange={prefs.setCheckpointsEnabled}
        />
      </div>

      <div className="settings__kv">
        <span className="settings__kv-key">
          Keep checkpoints
          <span className="settings__key-hint">
            Older refs can be cleaned up per project in the project settings.
          </span>
        </span>
        <select
          className="field__input field__input--tiny"
          value={prefs.checkpointRetentionDays}
          onChange={(e) =>
            prefs.setCheckpointRetentionDays(Number(e.target.value))
          }
        >
          {[7, 14, 30, 90].map((d) => (
            <option key={d} value={d}>
              {d} days
            </option>
          ))}
        </select>
      </div>

      <h3 className="settings__section-title">After a run</h3>

      <div className="settings__kv">
        <span className="settings__kv-key">
          Run checks
          <span className="settings__key-hint">
            Which commands those are is set per project.
          </span>
        </span>
        <GateSelect value={prefs.verifyMode} onChange={prefs.setVerifyMode} />
      </div>

      <div className="settings__kv">
        <span className="settings__kv-key">
          Auto-fix
          <span className="settings__key-hint">
            If a check is red, the app sends the error back to the agent and checks again. Also applies to check steps in flows. Every attempt costs tokens; after that, you decide.
          </span>
        </span>
        <select
          className="field__input field__input--tiny"
          value={prefs.autoFixAttempts}
          onChange={(e) => prefs.setAutoFixAttempts(Number(e.target.value))}
        >
          <option value={0}>Off</option>
          <option value={1}>1 attempt</option>
          <option value={2}>2 attempts</option>
          <option value={3}>3 attempts</option>
        </select>
      </div>

      <h3 className="settings__section-title">Flows</h3>

      <div className="settings__kv">
        <span className="settings__kv-key">
          Next step
          <span className="settings__key-hint">
            A gate in a flow always waits for you, whatever this says.
          </span>
        </span>
        <GateSelect
          value={prefs.flowAdvanceMode}
          onChange={prefs.setFlowAdvanceMode}
        />
      </div>

      <div className="settings__kv">
        <span className="settings__kv-key">
          Send Enter automatically
          <span className="settings__key-hint">
            Dragging pastes the prompt and lets you send it. A flow can only move on if something is sent, which is why it is allowed inside flows. “Always” means every injected prompt goes out right away; a prompt that comes in through MCP is never sent automatically.
          </span>
        </span>
        <select
          className="field__input field__input--tiny"
          value={prefs.autoSubmit}
          onChange={(e) =>
            prefs.setAutoSubmit(e.target.value as typeof prefs.autoSubmit)
          }
        >
          <option value="never">Never</option>
          <option value="flows">Only in flows</option>
          <option value="always">Always</option>
        </select>
      </div>

      <h3 className="settings__section-title">Briefing</h3>

      <div className="settings__kv">
        <span className="settings__kv-key">
          Send project briefing
          <span className="settings__key-hint">
            The text itself is set per project. Claude keeps it in session context, so once per pane is usually enough.
          </span>
        </span>
        <select
          className="field__input field__input--tiny"
          value={prefs.briefingMode}
          onChange={(e) =>
            prefs.setBriefingMode(e.target.value as typeof prefs.briefingMode)
          }
        >
          <option value="off">Never</option>
          <option value="first-per-pane">First prompt per pane</option>
          <option value="always">With every prompt</option>
        </select>
      </div>

      <h3 className="settings__section-title">History</h3>

      <div className="settings__kv">
        <span className="settings__kv-key">
          Saved runs
          <span className="settings__key-hint">
            At most {MAX_RUNS}; older ones are cleaned up automatically, output included. Runs stay on this device.
          </span>
        </span>
        <span className="settings__badge">{runCount}</span>
      </div>

      <div className="settings__kv">
        <span className="settings__kv-key">Clear all runs</span>
        <button
          type="button"
          className="btn btn--danger btn--small"
          disabled={runCount === 0}
          onClick={async () => {
            const ok = await confirm({
              title: "Clear runs",
              message:
                "The whole journal and all saved output disappear. The checkpoints in your git repos stay; clean those up per project.",
              confirmLabel: "Clear",
              destructive: true,
            });
            if (ok) await clearAll();
          }}
        >
          Clear
        </button>
      </div>
    </>
  );
}

function GateSelect({
  value,
  onChange,
}: {
  value: GateMode;
  onChange: (mode: GateMode) => void;
}) {
  return (
    <select
      className="field__input field__input--tiny"
      value={value}
      onChange={(e) => onChange(e.target.value as GateMode)}
    >
      {GATE_OPTIONS.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
