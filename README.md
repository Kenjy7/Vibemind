# Vibemind

Parallel Claude Code orchestration. Spawn meerdere Claude-sessies in panes, sleep skills/taken erin, en zie in één oogopslag welke wachten op input.

## Development

```bash
pnpm install
pnpm tauri dev
```

## MCP server

Vibemind ships met een MCP-server zodat Claude Code (en andere MCP-clients) live kunnen lezen welke workspaces, taken en panes je open hebt staan.

### Bouwen

```bash
cd src-tauri
cargo build --release --bin vibemind-mcp
```

Het binary staat dan op `src-tauri/target/release/vibemind-mcp`. Kopieer het naar een vaste plek, bv.:

```bash
cp src-tauri/target/release/vibemind-mcp ~/.local/bin/vibemind-mcp
```

### Toevoegen aan Claude Code

```bash
claude mcp add vibemind ~/.local/bin/vibemind-mcp
```

Of edit handmatig je Claude Code MCP-config en voeg toe:

```json
{
  "mcpServers": {
    "vibemind": {
      "command": "/Users/<jou>/.local/bin/vibemind-mcp"
    }
  }
}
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

Mutaties via MCP zijn file-locked (`tasks.json.lock`) en de GUI ziet ze live via een fs-watcher (~250ms latency). De GUI dump't ook elke 5s de gerenderde tekst van elke pane naar `<config>/panes/<paneId>.txt` zodat `read_pane_output` actuele output kan teruggeven.

**Pane injection via MCP** werkt zo: roep `assign_task_to_pane(taskId, paneId)` aan, de GUI's fs-watcher pikt de wijziging op en injecteert de task body in de PTY. Voor een ad-hoc prompt zonder bestaande task: `create_task` → `assign_task_to_pane`.

### Voorbeeld-vragen aan Claude (na connect)

- "Welke Vibemind-taken staan er nog open?"
- "Welke andere panes werken er aan dit project?"
- "Geef me de taken in workspace `syndicus`."

De server leest direct uit `~/Library/Application Support/be.jukecoding.vibemind/{tasks.json,vibemind.json}`, dus elke call is altijd verse data.

## Keyboard shortcuts

| Shortcut | Actie |
|---|---|
| `Cmd+T` | Nieuwe Claude pane |
| `Cmd+Shift+T` | Nieuwe shell pane |
| `Cmd+W` | Sluit focused pane |
| `Cmd+1..9` | Switch workspace |
| `Cmd+[` / `Cmd+]` | Focus vorige/volgende pane |
| `Cmd+P` | Skill picker |
| `Cmd+J` | Toggle task drawer |
| `Cmd+M` | Voice input |
