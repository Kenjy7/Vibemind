import { usePrefsStore, type GateMode } from "../store/prefs";
import { useRunsStore, MAX_RUNS } from "../store/runs";
import { useConfirm } from "./ConfirmModal";
import { Switch } from "./Switch";

// Alles wat de app zelf zou kunnen doen, staat standaard op voorstellen-en-
// wachten. Zelfde drietrap en dezelfde woorden als de limiet-modus, zodat er één
// mentaal model is.

const GATE_OPTIONS: { value: GateMode; label: string }[] = [
  { value: "off", label: "Nooit" },
  { value: "ask", label: "Vraag het me" },
  { value: "auto", label: "Doe het zelf" },
];

export function RunSettings() {
  const prefs = usePrefsStore();
  const runCount = useRunsStore((s) => s.runs.length);
  const clearAll = useRunsStore((s) => s.clearAll);
  const confirm = useConfirm();

  return (
    <>
      <h3 className="settings__section-title">Veiligheidsnet</h3>

      <div className="settings__kv">
        <span className="settings__kv-key">
          Terugdraaipunt vóór elke prompt
          <span className="settings__key-hint">
            Legt de werkmap vast in git zonder je index, HEAD of stash aan te
            raken. Zonder dit is een run niet omkeerbaar.
          </span>
        </span>
        <Switch
          checked={prefs.checkpointsEnabled}
          onChange={prefs.setCheckpointsEnabled}
        />
      </div>

      <div className="settings__kv">
        <span className="settings__kv-key">
          Checkpoints bewaren
          <span className="settings__key-hint">
            Oudere refs kunnen per project opgeruimd worden in de
            projectinstellingen.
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
              {d} dagen
            </option>
          ))}
        </select>
      </div>

      <h3 className="settings__section-title">Na een run</h3>

      <div className="settings__kv">
        <span className="settings__kv-key">
          Controles draaien
          <span className="settings__key-hint">
            Welke commando's dat zijn, stel je per project in.
          </span>
        </span>
        <GateSelect value={prefs.verifyMode} onChange={prefs.setVerifyMode} />
      </div>

      <div className="settings__kv">
        <span className="settings__kv-key">
          Automatisch herstellen
          <span className="settings__key-hint">
            Is een controle rood, dan stuurt de app de fout zelf terug naar de
            agent en controleert opnieuw. Geldt ook voor controle-stappen in
            flows. Elke poging kost tokens; daarna beslis jij.
          </span>
        </span>
        <select
          className="field__input field__input--tiny"
          value={prefs.autoFixAttempts}
          onChange={(e) => prefs.setAutoFixAttempts(Number(e.target.value))}
        >
          <option value={0}>Uit</option>
          <option value={1}>1 poging</option>
          <option value={2}>2 pogingen</option>
          <option value={3}>3 pogingen</option>
        </select>
      </div>

      <h3 className="settings__section-title">Flows</h3>

      <div className="settings__kv">
        <span className="settings__kv-key">
          Volgende stap
          <span className="settings__key-hint">
            Een poort in een flow wacht altijd op jou, wat hier ook staat.
          </span>
        </span>
        <GateSelect
          value={prefs.flowAdvanceMode}
          onChange={prefs.setFlowAdvanceMode}
        />
      </div>

      <div className="settings__kv">
        <span className="settings__kv-key">
          Zelf Enter sturen
          <span className="settings__key-hint">
            Slepen plakt de prompt en laat jou versturen. Een flow kan alleen
            doorlopen als er verstuurd wordt — daarom mag dat binnen flows.
            “Altijd” betekent dat elke geïnjecteerde prompt direct afgaat; een
            prompt die via MCP binnenkomt wordt nooit automatisch verstuurd.
          </span>
        </span>
        <select
          className="field__input field__input--tiny"
          value={prefs.autoSubmit}
          onChange={(e) =>
            prefs.setAutoSubmit(e.target.value as typeof prefs.autoSubmit)
          }
        >
          <option value="never">Nooit</option>
          <option value="flows">Alleen in flows</option>
          <option value="always">Altijd</option>
        </select>
      </div>

      <h3 className="settings__section-title">Briefing</h3>

      <div className="settings__kv">
        <span className="settings__kv-key">
          Projectbriefing meesturen
          <span className="settings__key-hint">
            De tekst zelf staat per project. Claude houdt hem in sessiecontext,
            dus één keer per pane is meestal genoeg.
          </span>
        </span>
        <select
          className="field__input field__input--tiny"
          value={prefs.briefingMode}
          onChange={(e) =>
            prefs.setBriefingMode(e.target.value as typeof prefs.briefingMode)
          }
        >
          <option value="off">Nooit</option>
          <option value="first-per-pane">Eerste prompt per pane</option>
          <option value="always">Bij elke prompt</option>
        </select>
      </div>

      <h3 className="settings__section-title">Historie</h3>

      <div className="settings__kv">
        <span className="settings__kv-key">
          Bewaarde runs
          <span className="settings__key-hint">
            Maximaal {MAX_RUNS}; ouder wordt automatisch opgeruimd, met uitvoer
            en al. Runs blijven op dit apparaat.
          </span>
        </span>
        <span className="settings__badge">{runCount}</span>
      </div>

      <div className="settings__kv">
        <span className="settings__kv-key">Alle runs wissen</span>
        <button
          type="button"
          className="btn btn--danger btn--small"
          disabled={runCount === 0}
          onClick={async () => {
            const ok = await confirm({
              title: "Runs wissen",
              message:
                "Het hele journaal en alle bewaarde uitvoer verdwijnen. De checkpoints in je git-repo's blijven staan — die ruim je per project op.",
              confirmLabel: "Wissen",
              destructive: true,
            });
            if (ok) await clearAll();
          }}
        >
          Wissen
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
