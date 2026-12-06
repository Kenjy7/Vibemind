import { SCROLLBACK_OPTIONS, usePrefsStore } from "../store/prefs";
import { Switch } from "./Switch";

export function TerminalSection() {
  const terminal = usePrefsStore((s) => s.terminal);
  const setTerminal = usePrefsStore((s) => s.setTerminal);

  return (
    <>
      <h3 className="settings__section-title">Terminal</h3>
      <p className="settings__section-sub">
        Changes apply right away to all open terminals and are kept for next sessions.
      </p>

      <div className="settings__kv">
        <span className="settings__kv-key">Font size</span>
        <span className="settings__kv-value settings__kv-control">
          <input
            type="range"
            className="settings__range"
            min={10}
            max={18}
            step={1}
            value={terminal.fontSize}
            onChange={(e) =>
              setTerminal({ fontSize: Number(e.target.value) })
            }
          />
          <span className="settings__range-label">{terminal.fontSize}px</span>
        </span>
      </div>

      <div className="settings__kv">
        <span className="settings__kv-key">Scrollback</span>
        <span className="settings__kv-value">
          <select
            className="field__input"
            value={terminal.scrollback}
            onChange={(e) =>
              setTerminal({ scrollback: Number(e.target.value) })
            }
          >
            {SCROLLBACK_OPTIONS.map((n) => (
              <option key={n} value={n}>
                {n.toLocaleString("en-GB")} lines
              </option>
            ))}
          </select>
        </span>
      </div>

      <div className="settings__kv">
        <span className="settings__kv-key">Blinking cursor</span>
        <span className="settings__kv-value">
          <Switch
            checked={terminal.cursorBlink}
            onChange={(v) => setTerminal({ cursorBlink: v })}
          />
        </span>
      </div>
    </>
  );
}
