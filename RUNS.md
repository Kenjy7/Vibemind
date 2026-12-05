# Runs, checkpoints, controles en flows — ontwerp

> Vibemind was sterk in het **starten** van werk (skills/bundels op een pane
> slepen) en had niets voor **tijdens** en **ná**. Dit doc beschrijft wat daar nu
> staat: één nieuw object — de **Run** — met daarop het journaal, het
> git-veiligheidsnet, de verificatie, de projectbriefing en de stap-pipelines.

## 1. Waarom één object

Elk van de vier dingen die ontbraken heeft hetzelfde nodig: een benoemd,
bewaard ding dat "één injectie in één pane" voorstelt. Bouw dat, en de rest hangt
eraan:

| Onderdeel | Wat het is in termen van `Run` |
|---|---|
| Journaal | de Run zelf + z'n output-snapshot |
| Veiligheidsnet | `run.checkpoint` → een git-ref, gemaakt vóór de injectie |
| Verificatie | `run.verify[]`, gevuld nadat de pane stil werd |
| Flows | een `FlowRun` = een geordende lijst Runs |
| Briefing | een voorvoegsel dat `startRun` vóór de prompt zet |

**De harde voorwaarde** was dat injecteren op vijf losse plekken gebeurde. Elke
plek die niet door de runner loopt, is een gat in het journaal *en* een run zonder
terugdraaipunt. Alle vijf lopen nu via `startRun` in `src/lib/runner.ts`:

- de drie takken van `handleDragEnd` (`src/App.tsx`) — taak, bundel, skill
- de skill-picker (Cmd+P, `src/components/SkillPicker.tsx`)
- de voice-overlay (Cmd+M, `src/components/VoiceOverlay.tsx`)
- `refreshTasksFromDisk` (`src/store/index.ts`) — de MCP-lus

`injectSkill` in `src/lib/terminals.ts` is ongewijzigd en is nu een interne
primitive van de runner.

Die laatste, de MCP-lus, gaat via een geregistreerde injector
(`setTaskInjector`) in plaats van een directe import — `store/index.ts` mag
`lib/runner.ts` niet importeren, want die importeert de store. Zelfde truc als
`applyTerminalPrefs` tussen prefs en terminals.

## 2. De levensloop van een run

`src/lib/runWatcher.ts`, gedreven door het `subscribeIdle`-signaal dat de app al
had:

```
injected  --pane verlaat de idle-set-->              working
working   --pane komt in de idle-set, ≥ MIN_RUN_MS--> idle   (snapshot + diff)
idle      --verifyMode ask|auto-->                   verifying → passed | failed
elke      --pane verdwijnt-->                        cancelled
working   --na 30 min-->                             idle (afgekapt)
```

Drie dingen maken dit betrouwbaar genoeg om op te bouwen:

1. **Een échte working→idle-overgang is vereist.** Een pane die al stil was toen
   we injecteerden blijft tot één poll-tick (500ms) in de idle-set staan; zonder
   deze eis zou een run "onmiddellijk klaar" lijken.
2. `MIN_RUN_MS = 4000` als tweede vangnet voor diezelfde race.
3. **Stilte is niet altijd klaar.** Claude Code is óók 3 seconden stil terwijl het
   wacht tot jij een Bash-commando goedkeurt. `src/lib/paneStateDetector.ts`
   (zelfde opzet als `limitDetector.ts`) herkent zulke vragen; zolang een pane op
   goedkeuring wacht, ronden we de run niet af en gaat een flow zeker niet door.

### De output-snapshot
`dumpPaneText` geeft de héle scrollback, niet "sinds de injectie". Groeit de
buffer alleen aan het eind, dan is het verschil met de tekst van vóór de injectie
precies de nieuwe output. Hertekent de TUI in plaats — het normale geval voor
Claude Code — dan is de staart van het scherm juist het goede antwoord: daar staat
het eindrapport.

Metadata gaat in `runs.json`, de zware tekst per run apart in
`runs/<id>.txt` en `runs/<id>.prompt.txt`. 400 runs × een snapshot van 32KB in
één JSON zou bij elke statuswijziging opnieuw geserialiseerd worden; zo blijft
`runs.json` klein. `run.outputTail` (laatste 1500 tekens) staat wél in de
metadata, zodat zoeken en de rij-preview de schijf niet raken.

Runs staan in een **eigen zustand-store** (`src/store/runs.ts`) en niet in
`useStore`: `startAutosave` en de vier `useStore.subscribe`-handlers in `sync.ts`
vuren op élke state-verandering, en een run die door vijf statussen tikt zou
tientallen `save_state`-calls en Supabase-diff-scans uitlokken. Zelfde keuze als
`accounts.ts` en `prefs.ts`.

## 3. Checkpoints — de mechaniek en waarom juist deze

De harde eis: dit mag de git-staat van de gebruiker **nooit** verstoren. Daarom
een wegwerp-indexbestand via `GIT_INDEX_FILE` (`src-tauri/src/git.rs`):

```
GIT_INDEX_FILE=<tmp> git read-tree HEAD     (overgeslagen bij unborn HEAD)
GIT_INDEX_FILE=<tmp> git add -A -- .        (incl. untracked, respecteert .gitignore)
GIT_INDEX_FILE=<tmp> git write-tree         -> TREE
git commit-tree TREE -p HEAD -m "…"         -> SHA
git update-ref refs/vibemind/checkpoints/<runId> SHA
```

| Alternatief | Waarom niet |
|---|---|
| `git stash create` | Neemt untracked bestanden niet mee — en een agent die een nieuw bestand aanmaakt is juist het normale geval. Geeft ook niets terug op een schone tree. |
| `git add -A` op de echte index | Inhoudelijk goed, maar vernielt de staging van de gebruiker. Niet acceptabel. |
| **`GIT_INDEX_FILE` + write-tree + commit-tree** | Inhoudelijk compleet (tracked + untracked, `.gitignore` gerespecteerd) én HEAD, de echte index, de werkmap en de stash blijven onaangeroerd. |

Het tijdelijke indexbestand staat **buiten** de repo (in de OS-tempmap): in een
linked worktree is `.git` een bestand en geen map, en we willen nooit racen met een
git-commando dat de gebruiker zelf draait. De blobs landen wél in de object-database
van de repo; dat moet ook, en is verder onschuldig.

`git`-commando's draaien met `-c core.hooksPath=…` naar een niet-bestaande map en
met alle geërfde `GIT_*`-variabelen gewist, zodat een hook of een omgeving nooit
kan meespelen in iets wat de gebruiker niet zelf startte.

### Randgevallen
- **geen git-repo / git niet gevonden** → `checkpoint: null`, de run loopt gewoon,
  de UI zegt "geen terugdraaipunt".
- **unborn HEAD** (verse `git init`) → `read-tree` overgeslagen, `commit-tree`
  zonder `-p`.
- **submodules** → alleen de gitlink wordt vastgelegd, niet de inhoud.
  Terugdraaien raakt de binnenkant van een submodule dus niet.
- **traag/groot** → het checkpoint krijgt een budget van 5 seconden. Daarboven
  injecteren we alsnog, zonder terugdraaipunt, met een melding. **Een checkpoint
  mag werk nooit ophouden.**

### Terugdraaien
Het gevaarlijke deel, want bestanden die ná het checkpoint zijn ontstaan
verdwijnen. Daarom:

1. `git_restore` maakt **eerst zijn eigen checkpoint** (`safetySha`) — de undo van
   de undo.
2. Het plan komt uit een tree-tree-diff tussen het checkpoint en een verse
   snapshot, niet uit `git diff` tegen de werkmap: alleen zo zitten bestanden die
   nú untracked zijn er ook in. `A` = weg bij terugdraaien, `M`/`D` = terugzetten.
3. De UI toont dat plan eerst (`git_restore_plan`) met de exacte lijst van wat
   verdwijnt, achter `useConfirm()`.
4. Terugzetten gebeurt met `git checkout <sha> -- <paden>` en óók een
   wegwerp-index, zodat de echte index en HEAD onaangeroerd blijven.

## 4. Controles (verificatie)

`onPtyExit` geeft **geen exit code** — de payload van `pty:<id>:exit` is leeg.
Verificatie kan dus niet via een PTY, en hoort daar ook niet: een build moet de
zichtbare terminal van de gebruiker niet volschrijven. Daarom het nieuwe
`run_check`-commando (`src-tauri/src/runs.rs`): een gewone
`std::process::Command`, `cwd` door dezelfde `FsRoots`-allowlist als de
bestandsverkenner, output gecapt op 64KB per stream (staart bewaard), gekild bij
timeout via een `try_wait`-lus.

Controles worden **per workspace** ingesteld (rechtsklik-achtige tandwielknop in
de sidebar) en worden **per cwd geserialiseerd**: twee panes in hetzelfde project
die tegelijk `pnpm build` starten schrijven in dezelfde output-map en verzieken
elkaars resultaat.

**Controles synchroniseren bewust níet** via Supabase, terwijl de briefing dat wél
doet. Een check is een shell-commando dat op jouw machine uitgevoerd wordt; kwam
het van de server, dan kon een teamlid — of een overgenomen account — code op jouw
machine laten draaien zodra het controleren op "automatisch" staat. Dat risico is
niet waard wat het oplevert: `pnpm build` typ je in tien seconden zelf.

## 5. Flows

Een bundel is één samengestelde mega-prompt; een flow is een echte pipeline.
`bundle-feature` en `bundle-incident` waren in werkelijkheid al volgordes, met een
`runNote` in één prompt gepropt — dat is de agent *vrágen* zich aan een volgorde te
houden in plaats van het te garanderen.

Stap-soorten: `skill` · `prompt` · `bundle` · `check` · `gate`. Doorgaan gebeurt
op het afronden van de vorige Run (`subscribeRunFinished`), niet op een timer.
Een `gate` wacht **altijd** op de gebruiker. `cancelFlow` laat panes en processen
bewust staan: jouw werk verdwijnt niet omdat de pipeline stopt.

### De twee echte beslissingen

**Auto-submit.** `injectSkill` plakt bewust zonder Enter ("de gebruiker beoordeelt
en verstuurt") en `sanitizeInjectedBody` strípt `\r` uit de body, omdat een
MCP-taakbody potentieel aanvaller-gestuurd is. Een stap-runner die stap 2
injecteert zou dus eeuwig blijven hangen: de pane wordt idle zonder dat de agent
iets deed. Oplossing:

1. **`sanitizeInjectedBody` verandert niet.** Een body kan nooit zelf versturen.
2. `submitPane()` schrijft `\r` als **aparte** write ná de paste. De enige Enter
   die de PTY ooit ziet, is er één die de app zélf besloot te sturen.
3. Pref `autoSubmit`: `never` · **`flows`** (standaard) · `always`.
4. Een prompt met `fromMcp: true` wordt **nooit** automatisch verstuurd, wat de
   pref ook zegt.

**Klik-om-te-spawnen** (het open punt uit `BUNDLES.md` §8) werkte niet omdat een
net toegevoegde pane nog geen PTY heeft: `addPane` zet hem alleen in de store, en
`ensureTerminal` start pas als `TerminalPane` mount. `waitForPaneReady` in
`terminals.ts` overbrugt dat in drie fasen — wachten tot de handle bestaat, de
spawn-promise afwachten, en dan wachten tot er output was en de pane 800ms stil is.
Daarmee werken ook flow-stappen met `target: "new"` en de bundel-als-stappen-knop.

## 6. Briefing

`Workspace.briefing` + `briefingEnabled`, in het Engels (de agent leest het),
gecapt op 4000 tekens, met pref `briefingMode`: `off` · **`first-per-pane`**
(standaard — Claude houdt hem in sessiecontext, dus herhalen kost alleen tokens) ·
`always`.

CLAUDE.md-koppeling is **twee handmatige knoppen**, geen live sync: automatisch
tweewegs synchroniseren van een bestand dat de agent zelf ook aanpast is een
lus-generator. Exporteren schrijft alleen tussen
`<!-- vibemind:begin -->` / `<!-- vibemind:end -->` en laat de rest van het bestand
staan.

## 7. Wat synct en wat niet

| Data | Waar | Waarom |
|---|---|---|
| Runs, flow-runs, checkpoints, verify-uitslagen | lokaal (`runs.json` + `runs/`) | verwijzen naar pane-id's, git-refs en lokale paden; output-snapshots kunnen fragmenten van terminaluitvoer bevatten |
| Eigen flows | lokaal (`flows.json`) | machine-onafhankelijk, dus ze *zouden* kunnen syncen — uitgesteld om deze levering op één `ALTER` te houden |
| Briefing | **Supabase `workspaces.briefing`** | een projecteigenschap die op elke machine waar is, net zoals `name` en `color` |
| Controles | lokaal | zie §4 |
| Prefs | localStorage | apparaatinstellingen, zoals `limitMode` |

Migratie `0014_briefing_and_skill_tags.sql`. Geen nieuwe RLS-policies nodig: het
zijn kolommen op tabellen waarvan de policies al op
`is_team_member(...) and has_app_access()` staan (0012/0013; sinds 0015 volstaat ingelogd zijn).

In `sync.ts` zijn er vier plekken, waarvan er één makkelijk te missen is:
`ServerWorkspace`, `serverToLocalWorkspace`, `localToServerWorkspace` én
**`wsFieldsChanged`** — die vergeleek alleen `name` en `color`, dus zonder die
regel zou een gewijzigde briefing nooit gepusht worden.

**Meegenomen bug:** `Skill.tags` overleefde de schijf-round-trip niet —
`serialize_skill`/`parse_skill_file` in `lib.rs` kenden `tags` niet en de
`skills`-tabel had er geen kolom voor. Eigen skills verloren dus hun tags. Nu
rond, met client-side filtering op het vocabulaire uit `src/types.ts`.

## 8. De poorten

Alles wat de app zélf zou kunnen doen, staat standaard op voorstellen-en-wachten —
hetzelfde `off | ask | auto`-patroon als `limitMode`, in dezelfde
banner-vorm als de `LimitController`.

| Pref | Default | Betekent |
|---|---|---|
| `checkpointsEnabled` | `true` | git-snapshot vóór elke injectie (raakt de werkmap niet) |
| `verifyMode` | `ask` | na een run: "controles draaien?" |
| `flowAdvanceMode` | `ask` | volgende flow-stap voorstellen |
| `autoSubmit` | `flows` | zie §5 |
| `briefingMode` | `first-per-pane` | zie §6 |
| `checkpointRetentionDays` | `14` | `git_prune_checkpoints`, per project |

Twee dingen hebben bewust géén poort, omdat ze niets veranderen: het vastleggen
van runs, en het maken van checkpoints. Alles wat schrijft of verstuurt — verify,
doorgaan, terugdraaien — vraagt.

## 9. MCP

Drie nieuwe **alleen-lezen** tools op de sidecar: `list_runs`, `read_run_output`
en `list_flows`. Daarmee kan de agent in pane 1 opvragen wat de run in pane 2
opleverde, inclusief of de build daarna nog groen was.

Bewust géén write-tool die een flow start: dat zou een model prompts laten
versturen in andere sessies.

## 10. Verifiëren

Er is geen test- of lint-script, dus: build + een handmatig scenario.

```bash
pnpm build                                  # tsc + vite
cargo check --manifest-path src-tauri/Cargo.toml
node scripts/gen-skills-doc.mjs --check     # valideert ook flow-stappen
```

**De veiligheidsassertie.** Dit moet slagen voordat checkpoints aan mogen. In een
scratch-repo met gestaged werk, ongestaged werk én een untracked bestand, direct
na een checkpoint:

- `git status --porcelain` is ongewijzigd
- `git stash list` is leeg
- `git rev-parse HEAD` is onbewogen
- `git ls-files -s <bestand>` toont dezelfde gestaged blob
- `git rev-parse refs/vibemind/checkpoints/<runId>` bestaat
- `git ls-tree -r --name-only <sha>` bevat het untracked bestand en **niet**
  `node_modules`

**Handmatig, in een verse scratch-repo als workspace**
1. Skill op een pane slepen → run verschijnt in de Runs-tab met een checkpoint.
2. Bestanden laten wijzigen → diff-stat en de Wijzigingen-tab kloppen met
   `git diff --stat`.
3. Een controle bewust laten falen → rode chip, `verify.code !== 0`, de fout in
   de staart.
4. Terugdraaien → bestanden terug, ná-het-checkpoint aangemaakte bestanden staan
   in de confirm-lijst, `safetySha` bestaat.
5. Flow met een poort → stap 1 draait en wordt verstuurd, stap 2 wacht, "Ga door"
   werkt, en de stap springt niet meteen door.
6. Workspace zonder git → run werkt, geen checkpoint, duidelijke melding.
7. Accountwissel → runs en run-bestanden zijn weg, briefing komt terug uit Supabase.
8. Windows: `pnpm`-shims zijn `.cmd`, dus `run_check` wrapt in PowerShell.

**Demo-modus** (`?demo=1`, DEV-only) heeft stubs voor `git_*` en `run_check`, en
behandelt een losse `\r` als submit — daarmee is het doorlopen van een flow in de
browser te filmen. De git-logica valt er **niet** mee te valideren; daarvoor is een
echte scratch-repo nodig.

## 11. Wat er bewust niet in zit

- **Parallelle flow-modus** (één pane per lens): `waitForPaneReady` maakt het nu
  mogelijk, maar N agents die tegelijk in dezelfde werkmap schrijven conflicteren.
  De echte oplossing is een git-worktree per pane; dat is een eigen project.
- **Flows syncen** over machines: eerst lokaal bewijzen dat het model klopt.
- **Eigen bundels persisteren** (`BUNDLES_VERSION` staat op 2 maar wordt door geen
  migratie gebruikt): flows dekken de behoefte.
- **Hunk-niveau diff-staging**: v1 is per bestand.
