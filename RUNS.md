# Runs, checkpoints, checks and flows: design

> Vibemind was strong at **starting** work (dragging skills and bundles onto a
> pane) and had nothing for **during** and **after**. This document describes what
> is there now: one new object, the **Run**, carrying the journal, the git safety
> net, verification, the project briefing and the step pipelines.

## 1. Why one object

Each of the four missing pieces needs the same thing: a named, stored item that
represents "one injection into one pane". Build that and the rest hangs off it:

| Part | What it is in terms of `Run` |
|---|---|
| Journal | the Run itself plus its output snapshot |
| Safety net | `run.checkpoint`, a git ref made before the injection |
| Verification | `run.verify[]`, filled after the pane went quiet |
| Flows | a `FlowRun` is an ordered list of Runs |
| Briefing | a prefix that `startRun` puts before the prompt |

**The hard requirement** was that injection happened in five separate places. Any
place that does not go through the runner is a hole in the journal *and* a run
without a restore point. All five now go through `startRun` in `src/lib/runner.ts`:

- the three branches of `handleDragEnd` (`src/App.tsx`): task, bundle, skill
- the skill picker (Cmd+P, `src/components/SkillPicker.tsx`)
- the voice overlay (Cmd+M, `src/components/VoiceOverlay.tsx`)
- `refreshTasksFromDisk` (`src/store/index.ts`): the MCP loop

`injectSkill` in `src/lib/terminals.ts` is unchanged and is now an internal
primitive of the runner.

The last one, the MCP loop, goes through a registered injector
(`setTaskInjector`) instead of a direct import: `store/index.ts` cannot import
`lib/runner.ts`, because that one imports the store. Same trick as
`applyTerminalPrefs` between prefs and terminals.

## 2. The lifecycle of a run

`src/lib/runWatcher.ts`, driven by the `subscribeIdle` signal the app already had:

```
injected  --pane leaves the idle set-->              working
working   --pane enters the idle set, ≥ MIN_RUN_MS--> idle   (snapshot + diff)
idle      --verifyMode ask|auto-->                   verifying → passed | failed
any       --pane disappears-->                       cancelled
working   --after 30 min-->                          idle (cut off)
```

Three things make this reliable enough to build on:

1. **A real working→idle transition is required.** A pane that was already quiet
   when we injected stays in the idle set for up to one poll tick (500ms); without
   this rule a run would look "done immediately".
2. `MIN_RUN_MS = 4000` as a second safety net for the same race.
3. **Quiet is not always done.** Claude Code is also quiet for 3 seconds while it
   waits for you to approve a Bash command. `src/lib/paneStateDetector.ts` (same
   setup as `limitDetector.ts`) recognises those questions; while a pane waits for
   approval, we do not finish the run and a flow certainly does not move on.

### The output snapshot
`dumpPaneText` returns the whole scrollback, not "since the injection". If the
buffer only grows at the end, the difference with the text from before the
injection is exactly the new output. If the TUI redraws in place, the normal case
for Claude Code, the tail of the screen is the right answer: that is where the
final report is.

Metadata goes into `runs.json`, the heavy text per run separately into
`runs/<id>.txt` and `runs/<id>.prompt.txt`. 400 runs × a 32KB snapshot in one
JSON file would be serialised again on every status change; this way `runs.json`
stays small. `run.outputTail` (last 1500 characters) does live in the metadata,
so search and the row preview do not touch the disk.

Runs live in their **own zustand store** (`src/store/runs.ts`) and not in
`useStore`: `startAutosave` and the four `useStore.subscribe` handlers in
`sync.ts` fire on every state change, and a run ticking through five statuses
would trigger dozens of `save_state` calls and Supabase diff scans. Same choice as
`accounts.ts` and `prefs.ts`.

## 3. Checkpoints: the mechanism and why this one

The hard requirement: this must **never** disturb the user's git state. Hence a
throwaway index file through `GIT_INDEX_FILE` (`src-tauri/src/git.rs`):

```
GIT_INDEX_FILE=<tmp> git read-tree HEAD     (skipped on an unborn HEAD)
GIT_INDEX_FILE=<tmp> git add -A -- .        (includes untracked, respects .gitignore)
GIT_INDEX_FILE=<tmp> git write-tree         -> TREE
git commit-tree TREE -p HEAD -m "…"         -> SHA
git update-ref refs/vibemind/checkpoints/<runId> SHA
```

| Alternative | Why not |
|---|---|
| `git stash create` | Does not include untracked files, and an agent creating a new file is the normal case. Also returns nothing on a clean tree. |
| `git add -A` on the real index | Correct in content, but wrecks the user's staging. Not acceptable. |
| **`GIT_INDEX_FILE` + write-tree + commit-tree** | Complete in content (tracked + untracked, `.gitignore` respected), and HEAD, the real index, the working folder and the stash stay untouched. |

The temporary index file lives **outside** the repo (in the OS temp folder): in a
linked worktree `.git` is a file, not a folder, and we never want to race a git
command the user runs themselves. The blobs do land in the repo's object database;
that is necessary and otherwise harmless.

`git` commands run with `-c core.hooksPath=…` pointing to a non-existent folder and
with all inherited `GIT_*` variables cleared, so a hook or an environment can never
play a part in something the user did not start.

### Edge cases
- **no git repo / git not found**: `checkpoint: null`, the run just goes ahead, the
  UI says "no restore point".
- **unborn HEAD** (fresh `git init`): `read-tree` is skipped, `commit-tree` runs
  without `-p`.
- **submodules**: only the gitlink is recorded, not the contents. Restoring does not
  touch the inside of a submodule.
- **slow / large**: the checkpoint gets a 5 second budget. Above that we inject
  anyway, without a restore point, with a notice. **A checkpoint must never hold up
  work.**

### Restoring
The dangerous part, because files created after the checkpoint disappear. So:

1. `git_restore` **first makes its own checkpoint** (`safetySha`): the undo of the
   undo.
2. The plan comes from a tree-to-tree diff between the checkpoint and a fresh
   snapshot, not from `git diff` against the working folder: only that way are
   files that are untracked now included. `A` = removed on restore, `M`/`D` =
   restored.
3. The UI shows that plan first (`git_restore_plan`) with the exact list of what
   disappears, behind `useConfirm()`.
4. Restoring uses `git checkout <sha> -- <paths>` with a throwaway index as well, so
   the real index and HEAD stay untouched.

## 4. Checks (verification)

`onPtyExit` gives **no exit code**: the payload of `pty:<id>:exit` is empty.
Verification can therefore not go through a PTY, and should not: a build should not
fill up the user's visible terminal. Hence the new `run_check` command
(`src-tauri/src/runs.rs`): a plain `std::process::Command`, `cwd` through the same
`FsRoots` allowlist as the file explorer, output capped at 64KB per stream (tail
kept), killed on timeout through a `try_wait` loop.

Checks are set **per workspace** (gear button in the sidebar) and are **serialised
per cwd**: two panes in the same project starting `pnpm build` at the same time
write to the same output folder and ruin each other's result.

**Checks deliberately do not sync** through Supabase, while the briefing does. A
check is a shell command that runs on your machine; if it came from the server, a
teammate (or a taken-over account) could make code run on your machine as soon as
checking is set to "automatic". That risk is not worth what it gives: you type
`pnpm build` yourself in ten seconds.

## 5. Flows

A bundle is one assembled mega-prompt; a flow is a real pipeline.
`bundle-feature` and `bundle-incident` were really sequences already, squeezed into
one prompt with a `runNote`: that is *asking* the agent to stick to an order instead
of guaranteeing it.

Step kinds: `skill` · `prompt` · `bundle` · `check` · `gate`. Moving on happens when
the previous Run finishes (`subscribeRunFinished`), not on a timer. A `gate`
**always** waits for the user. `cancelFlow` deliberately leaves panes and processes
running: your work does not disappear because the pipeline stops.

### The two real decisions

**Auto-submit.** `injectSkill` deliberately pastes without Enter ("the user reviews
and sends") and `sanitizeInjectedBody` strips `\r` from the body, because an MCP
task body is potentially attacker-controlled. A step runner injecting step 2 would
therefore hang forever: the pane goes idle without the agent doing anything.
Solution:

1. **`sanitizeInjectedBody` does not change.** A body can never send itself.
2. `submitPane()` writes `\r` as a **separate** write after the paste. The only
   Enter the PTY ever sees is one the app decided to send itself.
3. Pref `autoSubmit`: `never` · **`flows`** (default) · `always`.
4. A prompt with `fromMcp: true` is **never** sent automatically, whatever the pref
   says.

**Click to spawn** (the open point from `BUNDLES.md` §8) did not work because a
freshly added pane has no PTY yet: `addPane` only puts it in the store, and
`ensureTerminal` starts when `TerminalPane` mounts. `waitForPaneReady` in
`terminals.ts` bridges that in three phases: wait until the handle exists, await
the spawn promise, and then wait until there was output and the pane has been quiet
for 800ms. That also makes flow steps with `target: "new"` and the
bundle-as-steps button work.

## 6. Briefing

`Workspace.briefing` + `briefingEnabled`, in English (the agent reads it), capped
at 4000 characters, with pref `briefingMode`: `off` · **`first-per-pane`**
(default: Claude keeps it in session context, so repeating it only costs tokens) ·
`always`.

The CLAUDE.md link is **two manual buttons**, not a live sync: automatically
two-way syncing a file the agent also edits is a loop generator. Exporting only
writes between `<!-- vibemind:begin -->` / `<!-- vibemind:end -->` and leaves the
rest of the file alone.

## 7. What syncs and what does not

| Data | Where | Why |
|---|---|---|
| Runs, flow runs, checkpoints, verify results | local (`runs.json` + `runs/`) | they point to pane ids, git refs and local paths; output snapshots can contain fragments of terminal output |
| Custom flows | local (`flows.json`) | machine-independent, so they *could* sync; postponed to keep this release on one `ALTER` |
| Briefing | **Supabase `workspaces.briefing`** | a project property that is true on every machine, like `name` and `color` |
| Checks | local | see §4 |
| Prefs | localStorage | device settings, like `limitMode` |

Migration `0014_briefing_and_skill_tags.sql`. No new RLS policies needed: these are
columns on tables whose policies already check
`is_team_member(...) and has_app_access()` (0012/0013; since 0015 being signed in is
enough).

In `sync.ts` there are four places, one of which is easy to miss:
`ServerWorkspace`, `serverToLocalWorkspace`, `localToServerWorkspace` and
**`wsFieldsChanged`**, which only compared `name` and `color`, so without that line
a changed briefing would never be pushed.

**Bug fixed along the way:** `Skill.tags` did not survive the disk round trip:
`serialize_skill`/`parse_skill_file` in `lib.rs` did not know `tags` and the
`skills` table had no column for it. Custom skills lost their tags. Now complete,
with client-side filtering on the vocabulary from `src/types.ts`.

## 8. The gates

Everything the app could do by itself defaults to suggest-and-wait: the same
`off | ask | auto` pattern as `limitMode`, in the same banner form as the
`LimitController`.

| Pref | Default | Meaning |
|---|---|---|
| `checkpointsEnabled` | `true` | git snapshot before every injection (does not touch the working folder) |
| `verifyMode` | `ask` | after a run: "run checks?" |
| `flowAdvanceMode` | `ask` | suggest the next flow step |
| `autoSubmit` | `flows` | see §5 |
| `briefingMode` | `first-per-pane` | see §6 |
| `checkpointRetentionDays` | `14` | `git_prune_checkpoints`, per project |

Two things deliberately have no gate, because they change nothing: recording runs
and making checkpoints. Everything that writes or sends (verify, moving on,
restoring) asks.

## 9. MCP

Three new **read-only** tools on the sidecar: `list_runs`, `read_run_output` and
`list_flows`. With those the agent in pane 1 can ask what the run in pane 2
produced, including whether the build was still green afterwards.

Deliberately no write tool that starts a flow: that would let a model send prompts
into other sessions.

## 10. Verifying

There is no test or lint script, so: build plus a manual scenario.

```bash
pnpm build                                  # tsc + vite
cargo check --manifest-path src-tauri/Cargo.toml
node scripts/gen-skills-doc.mjs --check     # also validates flow steps
```

**The safety assertion.** This must pass before checkpoints may be on. In a scratch
repo with staged work, unstaged work and an untracked file, right after a
checkpoint:

- `git status --porcelain` is unchanged
- `git stash list` is empty
- `git rev-parse HEAD` has not moved
- `git ls-files -s <file>` shows the same staged blob
- `git rev-parse refs/vibemind/checkpoints/<runId>` exists
- `git ls-tree -r --name-only <sha>` contains the untracked file and **not**
  `node_modules`

**Manually, with a fresh scratch repo as workspace**
1. Drag a skill onto a pane: the run appears in the Runs tab with a checkpoint.
2. Let it change files: the diff stat and the Changes tab match `git diff --stat`.
3. Make a check fail on purpose: red chip, `verify.code !== 0`, the error in the
   tail.
4. Restore: files are back, files created after the checkpoint are in the confirm
   list, `safetySha` exists.
5. Flow with a gate: step 1 runs and is sent, step 2 waits, "Continue" works, and
   the step does not skip ahead immediately.
6. Workspace without git: the run works, no checkpoint, clear notice.
7. Account switch: runs and run files are gone, the briefing comes back from
   Supabase.
8. Windows: `pnpm` shims are `.cmd`, so `run_check` wraps in PowerShell.

**Demo mode** (`?demo=1`, DEV only) has stubs for `git_*` and `run_check`, and
treats a lone `\r` as submit, so walking through a flow can be recorded in the
browser. The git logic cannot be validated with it; that needs a real scratch repo.

## 11. What is deliberately not in it

- **Parallel flow mode** (one pane per lens): `waitForPaneReady` makes it possible
  now, but N agents writing in the same working folder at once conflict. The real
  solution is a git worktree per pane; that is a project of its own.
- **Syncing flows** across machines: first prove locally that the model is right.
- **Persisting custom bundles**: flows cover the need.
- **Hunk-level diff staging**: v1 is per file.
