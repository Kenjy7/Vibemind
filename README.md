# Vibemind

Desktop-app om meerdere Claude Code-sessies naast elkaar te laten werken en ze in één oogopslag op te volgen.

Wie met AI-agents bouwt, heeft al snel drie of vier terminals open en verliest het overzicht: welke sessie wacht op input, wat heeft ze veranderd, en hoe draai je het terug als het misloopt? Vibemind zet al die sessies in één venster en houdt bij wat elke sessie gedaan heeft.

![Twee Claude Code-sessies die tegelijk werken in Vibemind](docs/demo.gif)

*Twee sessies in verschillende projecten werken tegelijk; rechts staan de skills en flows die je op een sessie kunt slepen. De getoonde uitvoer is voorbeelddata.*

## Wat het doet

- **Panes naast elkaar:** start meerdere Claude Code- en shell-sessies in een raster en zie meteen welke wacht op input. Optioneel een melding op je bureaublad.
- **Skills en taken slepen:** sleep een herbruikbare prompt (skill), een bundel van skills of een taak van het kanbanbord op een pane, en die wordt uitgevoerd.
- **Runs met terugdraaipunt:** elke prompt wordt een *run* in een journaal, met een git-checkpoint van vlak ervoor, de uitvoer van de agent en een diff van wat er veranderde. Eén klik zet alles terug.
- **Automatische controles:** na een run kan Vibemind je build of tests draaien. Faalt dat, dan stuurt het de fout terug naar de agent om te herstellen.
- **Flows:** skills achter elkaar als pipeline, met goedkeuringsmomenten ertussen.
- **Eigen MCP-server:** Claude Code kan zelf lezen welke taken, panes en runs er open staan, en taken aanmaken of toewijzen.
- **Extra's:** spraakinvoer, bestandsverkenner met editor, meerdere accounts, en een web-versie van het kanbanbord die realtime synchroniseert.

![Vibemind met twee afgewerkte sessies en de skillbibliotheek](docs/screenshot.png)

## Stack

| Laag | Technologie |
|---|---|
| Desktop-shell | Tauri 2 (Rust) |
| Interface | React, TypeScript, Vite, Zustand |
| Terminals | xterm.js met een PTY in Rust |
| Editor | CodeMirror |
| Sync en login | Supabase (Postgres, Auth, Realtime, RLS) |
| MCP-server | Rust, meegebundeld als sidecar |
| Releases | GitHub Actions voor macOS (Intel en Apple Silicon) en Windows |

## Aan de slag

Vereisten: Node 20+, pnpm, de Rust-toolchain en de [Claude Code CLI](https://docs.claude.com/en/docs/claude-code).

```bash
pnpm install
cp .env.example .env   # optioneel: vul je Supabase-gegevens in voor sync
pnpm tauri dev
```

## Projectstructuur

```
src/            React-interface (componenten, store, runner, flows)
src-tauri/      Rust: PTY's, git-checkpoints, bestandstoegang, MCP-server
web/            Web-versie van het kanbanbord (PWA)
supabase/       Databasemigraties met RLS-policies
docs/           Setup-handleidingen en ontwerpdocumenten
```

## Documentatie

- [RUNS.md](./RUNS.md): ontwerp van runs, checkpoints, controles en flows
- [SKILLS.md](./SKILLS.md): catalogus van de ingebouwde skills
- [BUNDLES.md](./BUNDLES.md): de bundels
- [docs/SUPABASE_SETUP.md](./docs/SUPABASE_SETUP.md): Supabase instellen

## MCP-server

Vibemind heeft een eigen MCP-server, zodat Claude Code (en andere MCP-clients) live kan lezen welke workspaces, taken en panes je open hebt staan.

### Koppelen aan Claude Code

**Instellingen → MCP-servers → "Koppel aan Claude Code"**. De binary wordt als sidecar met de app meegebundeld (`scripts/build-mcp.mjs` + `externalBin`), dus er valt niets handmatig te bouwen.

Handmatig koppelen kan ook (de instellingen tonen het exacte commando als de `claude` CLI niet gevonden wordt):

```bash
claude mcp add --scope user vibemind "<pad-naar-vibemind-mcp>"
```

### Beschikbare tools

| Tool | Beschrijving |
|------|---|
| `list_tasks` | Alle taken (optioneel filter `workspaceId`) |
| `list_workspaces` | Alle workspaces met map, naam en kleur |
| `list_panes` | Lopende panes, met de taak die eraan gekoppeld is |
| `update_task_status` | Zet een taak op `todo`, `doing` of `done` |
| `create_task` | Maak een nieuwe taak aan in een workspace |
| `assign_task_to_pane` | Koppel een taak aan een pane; de app injecteert ze meteen |
| `read_pane_output` | Lees de tekst van een pane (zonder ANSI), optioneel enkel de laatste regels |
| `list_skills` | Alle skills met hun inhoud |
| `list_runs` | Het runjournaal met controle-uitslag, diff en checkpoint |
| `read_run_output` | De uitvoer (of de prompt) van één run |
| `list_flows` | De beschikbare pipelines |

De run-tools zijn bewust **alleen-lezen**: een tool die flows kan starten, zou een model prompts laten versturen in andere sessies.

Wijzigingen via MCP gebruiken een file-lock (`tasks.json.lock`), en de app ziet ze live via een file-watcher (ongeveer 250 ms vertraging). De server leest rechtstreeks uit de config-map van de app:

- macOS: `~/Library/Application Support/be.jukecoding.vibemind/`
- Windows: `%APPDATA%\be.jukecoding.vibemind\`

## Sneltoetsen

| Sneltoets (Ctrl op Windows) | Actie |
|---|---|
| `Cmd+T` | Nieuwe Claude-pane |
| `Cmd+Shift+T` | Nieuwe shell-pane |
| `Cmd+W` | Pane sluiten |
| `Cmd+1..9` | Andere workspace |
| `Cmd+J` | Lade openen (taken, runs, wijzigingen) |
| `Cmd+[` / `Cmd+]` | Vorige of volgende pane |
| `Cmd+P` | Skill kiezen |
| `Cmd+M` | Spraakinvoer |

## Status

Versie 0.1, in actieve ontwikkeling. Gebouwd door [Kenjy Parent](https://github.com/Kenjy7).
