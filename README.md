# Vibemind

Parallel Claude Code orchestration. Spawn meerdere Claude-sessies in panes, sleep skills/taken erin, en zie in één oogopslag welke wachten op input.

Elke geïnjecteerde prompt wordt een **run**: vastgelegd in een journaal, met een
git-terugdraaipunt van vlak ervoor, de uitvoer van de agent, en — als je dat
aanzet — het resultaat van je build erna. **Flows** draaien skills als echte
stap-pipeline met goedkeuringspoorten ertussen. Zie [RUNS.md](./RUNS.md) voor het
ontwerp, [SKILLS.md](./SKILLS.md) voor de catalogus en [BUNDLES.md](./BUNDLES.md)
voor de bundels.

## Development

```bash
pnpm install
pnpm tauri dev
```

## MCP server

Vibemind ships met een MCP-server zodat Claude Code (en andere MCP-clients) live kunnen lezen welke workspaces, taken en panes je open hebt staan.

### Koppelen aan Claude Code

**Instellingen → MCP-servers → "Koppel aan Claude Code"** — klaar. De binary wordt als sidecar met de app meegebundeld (`scripts/build-mcp.mjs` + `externalBin`), dus er valt niets handmatig te bouwen of kopiëren.

Handmatig koppelen kan nog steeds (de instellingen-sectie toont het exacte commando als de `claude` CLI niet gevonden wordt):

```bash
claude mcp add --scope user vibemind "<pad-naar-vibemind-mcp>"
```

### Beschikbare tools

| Tool | Beschrijving |
|------|---|
| `list_tasks` | Alle taken (optioneel filter `workspaceId`) |
| `list_workspaces` | Alle Vibemind-workspaces met cwd, naam, kleur |
| `list_panes` | Lopende panes, verrijkt met `currentTask` (de doing-task aan die pane) |
| `update_task_status` | Verplaats een taak naar `todo` / `doing` / `done`. Bij `done` wordt de pane-assign opgeruimd. |
| `create_task` | Maak een nieuwe taak aan in een workspace. |
| `assign_task_to_pane` | Koppel taak aan een lopende pane. GUI auto-injecteert de body in die pane. |
| `read_pane_output` | Lees gerenderde tekst (geen ANSI) van een pane. Optioneel `maxLines` voor tail. |
| `list_skills` | Lijst van alle skills met body — om bv. via `create_task` als prompt te hergebruiken. |
| `list_runs` | Het runjournaal: elke geïnjecteerde prompt met verify-uitslag, diff-stat en checkpoint. Zo ziet de agent in pane 1 wat pane 2 al deed. |
| `read_run_output` | De vastgelegde uitvoer (of de prompt) van één run. |
| `list_flows` | De stap-pipelines die deze install kent. |

De drie run-tools zijn **alleen-lezen**. Een write-tool die een flow kan starten
zou een model prompts laten versturen in andere sessies; dat is bewust niet
beschikbaar.

Mutaties via MCP zijn file-locked (`tasks.json.lock`) en de GUI ziet ze live via een fs-watcher (~250ms latency). De GUI dump't ook elke 5s de gerenderde tekst van elke pane naar `<config>/panes/<paneId>.txt` zodat `read_pane_output` actuele output kan teruggeven.

**Pane injection via MCP** werkt zo: roep `assign_task_to_pane(taskId, paneId)` aan, de GUI's fs-watcher pikt de wijziging op en injecteert de task body in de PTY. Voor een ad-hoc prompt zonder bestaande task: `create_task` → `assign_task_to_pane`.

### Voorbeeld-vragen aan Claude (na connect)

- "Welke Vibemind-taken staan er nog open?"
- "Welke andere panes werken er aan dit project?"
- "Geef me de taken in workspace `syndicus`."

De server leest direct uit de config-map van de app (`tasks.json`, `vibemind.json`), dus elke call is altijd verse data:

- macOS: `~/Library/Application Support/be.jukecoding.vibemind/`
- Windows: `%APPDATA%\be.jukecoding.vibemind\`

## Keyboard shortcuts

| Shortcut (Ctrl op Windows) | Actie |
|---|---|
| `Cmd+T` | Nieuwe Claude pane |
| `Cmd+Shift+T` | Nieuwe shell pane |
| `Cmd+W` | Sluit focused pane |
| `Cmd+1..9` | Switch workspace |
| `Cmd+J` | Lade openen (Taken · Runs · Wijzigingen) |
| `Cmd+[` / `Cmd+]` | Focus vorige/volgende pane |
| `Cmd+P` | Skill picker |
| `Cmd+M` | Voice input |
