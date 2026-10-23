// Git-veiligheidsnet voor runs.
//
// Vóór elke geïnjecteerde prompt leggen we de volledige werkmap vast, zodat er
// altijd één knop "terug naar vlak vóór deze run" is. De harde eis: dit mag de
// git-staat van de gebruiker NOOIT verstoren.
//
// Daarom werken we met een wegwerp-indexbestand via GIT_INDEX_FILE:
//
//   GIT_INDEX_FILE=<tmp> git read-tree HEAD     (overgeslagen bij unborn HEAD)
//   GIT_INDEX_FILE=<tmp> git add -A             (incl. untracked, respecteert .gitignore)
//   GIT_INDEX_FILE=<tmp> git write-tree         -> TREE
//   git commit-tree TREE -p HEAD -m "…"         -> SHA
//   git update-ref refs/vibemind/checkpoints/<runId> SHA
//
// De échte .git/index wordt zo nooit aangeraakt: geen verrassend gestaged werk,
// geen stash-entries, geen HEAD-beweging, geen reflog-ruis op de branch van de
// gebruiker. `git stash create` kan dit niet: dat neemt untracked bestanden
// standaard niet mee. En `git add -A` op de echte index zou de staging van de
// gebruiker vernielen.
//
// Beperking, bewust: submodules worden als gitlink vastgelegd, niet als inhoud.
// Terugdraaien raakt de binnenkant van een submodule dus niet.

use std::path::{Path, PathBuf};
use std::process::Command;

use serde::Serialize;
use tauri::State;

use crate::{resolve_within_roots, FsRoots};

const CHECKPOINT_REF_PREFIX: &str = "refs/vibemind/checkpoints";
const MAX_DIFF_BYTES: usize = 256 * 1024;
// Het tijdsbudget voor een checkpoint zit in de frontend (lib/runner.ts): die kapt
// af en injecteert zonder terugdraaipunt, zodat werk nooit op git wacht. Deze
// commando's zijn kortlevend en gebruiken Command::output(), dat op het proces
// wacht.

// ---- Uitvoeren -----------------------------------------------------------

fn base_command(dir: &Path) -> Command {
    let mut cmd = Command::new("git");
    cmd.current_dir(dir);
    cmd.stdin(std::process::Stdio::null());
    // Een geërfde GIT_DIR/GIT_WORK_TREE/GIT_INDEX_FILE uit de omgeving van de
    // app zou onze commando's naar een ándere repo kunnen wijzen. Wis alles en
    // zet daarna expliciet wat we wél willen.
    for (key, _) in std::env::vars() {
        if key.starts_with("GIT_") {
            cmd.env_remove(&key);
        }
    }
    // Nooit om credentials of een editor vragen: dit draait zonder terminal.
    cmd.env("GIT_TERMINAL_PROMPT", "0");
    cmd.env("GIT_OPTIONAL_LOCKS", "0");
    cmd.env("GIT_EDITOR", "true");
    // Hooks van de repo mogen niet vuren omdat Vibemind een checkpoint maakt.
    // Een pre-commit hook hoort bij een commit die de gebruiker zelf doet.
    cmd.arg("-c").arg("core.hooksPath=/vibemind/no/hooks");
    // Submodules bewust niet meenemen (zie de module-comment).
    cmd.arg("-c").arg("submodule.recurse=false");
    // Paden letterlijk teruggeven, ook met accenten of spaties ("café.ts" i.p.v.
    // "\"caf\303\251.ts\""), anders vinden restore en diff het bestand niet.
    cmd.arg("-c").arg("core.quotePath=false");
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    cmd
}

struct GitOut {
    ok: bool,
    stdout: String,
    stderr: String,
}

fn run_git(dir: &Path, args: &[&str], index_file: Option<&Path>) -> Result<GitOut, String> {
    let mut cmd = base_command(dir);
    cmd.args(args);
    if let Some(idx) = index_file {
        cmd.env("GIT_INDEX_FILE", idx);
    }
    let out = cmd
        .output()
        .map_err(|e| format!("git niet uitvoerbaar: {e}"))?;
    Ok(GitOut {
        ok: out.status.success(),
        stdout: String::from_utf8_lossy(&out.stdout).trim_end().to_string(),
        stderr: String::from_utf8_lossy(&out.stderr).trim_end().to_string(),
    })
}

/// Zoals run_git, maar een niet-nul exit is een fout met de stderr erin.
fn git_ok(dir: &Path, args: &[&str], index_file: Option<&Path>) -> Result<String, String> {
    let out = run_git(dir, args, index_file)?;
    if !out.ok {
        return Err(format!("git {}: {}", args.join(" "), out.stderr));
    }
    Ok(out.stdout)
}

// ---- Repo-info -----------------------------------------------------------

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RepoInfo {
    pub is_repo: bool,
    /// Absolute repo-root; alle andere commando's draaien hiervandaan.
    pub root: Option<String>,
    pub head: Option<String>,
    pub branch: Option<String>,
    pub dirty: bool,
}

#[tauri::command(async)]
pub fn git_available() -> bool {
    let mut cmd = Command::new("git");
    cmd.arg("--version");
    cmd.stdin(std::process::Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    cmd.output().map(|o| o.status.success()).unwrap_or(false)
}

#[tauri::command(async)]
pub fn git_repo_info(cwd: String, state: State<FsRoots>) -> Result<RepoInfo, String> {
    let dir = resolve_within_roots(&cwd, &state)?;
    let toplevel = run_git(&dir, &["rev-parse", "--show-toplevel"], None)?;
    if !toplevel.ok {
        return Ok(RepoInfo {
            is_repo: false,
            root: None,
            head: None,
            branch: None,
            dirty: false,
        });
    }
    let root = PathBuf::from(toplevel.stdout.trim());
    let head = run_git(&root, &["rev-parse", "HEAD"], None)?;
    let branch = run_git(&root, &["rev-parse", "--abbrev-ref", "HEAD"], None)?;
    let status = run_git(&root, &["status", "--porcelain"], None)?;
    Ok(RepoInfo {
        is_repo: true,
        root: Some(root.to_string_lossy().into_owned()),
        // Een verse repo zonder commits heeft geen HEAD — dat is geen fout.
        head: head.ok.then_some(head.stdout),
        branch: branch.ok.then_some(branch.stdout),
        dirty: !status.stdout.trim().is_empty(),
    })
}

/// Repo-root van `cwd`, of een fout als het geen repo is.
fn repo_root(cwd: &str, state: &State<FsRoots>) -> Result<PathBuf, String> {
    let dir = resolve_within_roots(cwd, state)?;
    let out = run_git(&dir, &["rev-parse", "--show-toplevel"], None)?;
    if !out.ok {
        return Err("geen git-repository".to_string());
    }
    Ok(PathBuf::from(out.stdout.trim()))
}

// ---- Checkpoint ----------------------------------------------------------

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Checkpoint {
    pub sha: String,
    pub tree: String,
    pub head: Option<String>,
}

/// Pad voor het wegwerp-indexbestand. Bewust BUITEN de repo: in een linked
/// worktree is `.git` een bestand en geen map, en we willen nooit racen met een
/// git-commando dat de gebruiker zelf draait. Git heeft hier alleen een
/// schrijfbaar pad nodig.
fn temp_index(root: &Path, tag: &str) -> PathBuf {
    // De commando's draaien async (parallel): twee snapshots met dezelfde tag,
    // bv. twee keer "now", mogen niet hetzelfde indexbestand delen.
    static SEQ: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
    let seq = SEQ.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
    // Neem de repo-root mee in de naam zodat twee workspaces elkaars index niet
    // overschrijven.
    let key: String = root
        .to_string_lossy()
        .chars()
        .filter(|c| c.is_ascii_alphanumeric())
        .rev()
        .take(24)
        .collect();
    std::env::temp_dir().join(format!(
        "vibemind-index-{key}-{tag}-{}-{seq}",
        std::process::id()
    ))
}

fn snapshot_tree(root: &Path, tag: &str) -> Result<(String, Option<String>), String> {
    let idx = temp_index(root, tag);
    // Altijd vers beginnen: een achtergebleven index van een gecrashte run zou
    // anders oude staat meenemen.
    let _ = std::fs::remove_file(&idx);

    let head = run_git(root, &["rev-parse", "--verify", "HEAD"], None)?;
    let head_sha = head.ok.then(|| head.stdout.clone());

    // Bij een unborn HEAD (nog geen commits) slaan we read-tree over: de lege
    // index is dan precies goed.
    if head_sha.is_some() {
        git_ok(root, &["read-tree", "HEAD"], Some(&idx))?;
    }
    git_ok(root, &["add", "-A", "--", "."], Some(&idx))?;
    let tree = git_ok(root, &["write-tree"], Some(&idx))?;

    let _ = std::fs::remove_file(&idx);
    Ok((tree, head_sha))
}

/// Leg de huidige werkmap vast en hang hem aan refs/vibemind/checkpoints/<id>.
#[tauri::command(async)]
pub fn git_checkpoint(
    cwd: String,
    run_id: String,
    label: String,
    state: State<FsRoots>,
) -> Result<Checkpoint, String> {
    let root = repo_root(&cwd, &state)?;
    let tag = sanitize_ref_component(&run_id)?;
    let (tree, head) = snapshot_tree(&root, &tag)?;

    let message = format!("vibemind checkpoint: {}", label.replace('\n', " "));
    let mut args: Vec<&str> = vec!["commit-tree", &tree];
    if let Some(h) = head.as_deref() {
        args.push("-p");
        args.push(h);
    }
    args.push("-m");
    args.push(&message);

    // Identiteit expliciet meegeven: commit-tree faalt als de gebruiker geen
    // user.email geconfigureerd heeft, en dat mag ons checkpoint niet blokkeren.
    let mut cmd = base_command(&root);
    cmd.args(&args);
    cmd.env("GIT_AUTHOR_NAME", "Vibemind");
    cmd.env("GIT_AUTHOR_EMAIL", "vibemind@localhost");
    cmd.env("GIT_COMMITTER_NAME", "Vibemind");
    cmd.env("GIT_COMMITTER_EMAIL", "vibemind@localhost");
    let out = cmd.output().map_err(|e| format!("commit-tree: {e}"))?;
    if !out.status.success() {
        return Err(format!(
            "commit-tree: {}",
            String::from_utf8_lossy(&out.stderr).trim()
        ));
    }
    let sha = String::from_utf8_lossy(&out.stdout).trim().to_string();

    let refname = format!("{CHECKPOINT_REF_PREFIX}/{tag}");
    git_ok(&root, &["update-ref", &refname, &sha], None)?;

    Ok(Checkpoint {
        sha,
        tree,
        head,
    })
}

/// Ref-componenten mogen geen `..`, spaties of pad-separators bevatten.
fn sanitize_ref_component(id: &str) -> Result<String, String> {
    let cleaned: String = id
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
        .take(64)
        .collect();
    if cleaned.is_empty() {
        return Err("ongeldig checkpoint-id".to_string());
    }
    Ok(cleaned)
}

// ---- Diff ----------------------------------------------------------------

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DiffStat {
    pub files: u32,
    pub insertions: u32,
    pub deletions: u32,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DiffFile {
    pub path: String,
    /// "M" gewijzigd · "A" nieuw · "D" verwijderd
    pub status: String,
    pub insertions: u32,
    pub deletions: u32,
    /// true = nog niet in git (untracked), dus er is geen echte diff.
    pub untracked: bool,
}

/// Waartegen vergelijken we? Een opgegeven eind-checkpoint, of — voor een run
/// die nog loopt — een verse snapshot van de werkmap.
///
/// Altijd tree-tegen-tree, net als plan_between. `git diff <sha>` tegen de
/// werkmap zag untracked bestanden niet, en `ls-files --others` gaf dan ELK
/// untracked bestand als "nieuw", ook als het er vóór de run al stond.
fn resolve_to(root: &Path, to_sha: Option<&str>) -> Result<String, String> {
    match to_sha.filter(|s| !s.is_empty()) {
        Some(sha) => Ok(sha.to_string()),
        None => Ok(snapshot_tree(root, "now")?.0),
    }
}

fn tree_diff_files(root: &Path, from: &str, to: &str) -> Result<Vec<DiffFile>, String> {
    // diff-tree (plumbing) doet geen rename-detectie: een rename is hier een D
    // plus een A, precies wat restore ook zo behandelt.
    let status = git_ok(root, &["diff-tree", "-r", "--name-status", from, to], None)?;
    let numstat = git_ok(root, &["diff-tree", "-r", "--numstat", from, to], None)?;

    let mut counts: std::collections::HashMap<String, (u32, u32)> =
        std::collections::HashMap::new();
    for line in numstat.lines() {
        let mut parts = line.splitn(3, '\t');
        let ins = parts.next().unwrap_or("0");
        let del = parts.next().unwrap_or("0");
        let Some(path) = parts.next() else { continue };
        // "-" betekent binair.
        counts.insert(
            path.to_string(),
            (ins.parse().unwrap_or(0), del.parse().unwrap_or(0)),
        );
    }

    let mut files = Vec::new();
    for line in status.lines() {
        let mut parts = line.splitn(2, '\t');
        let Some(code) = parts.next() else { continue };
        let Some(path) = parts.next() else { continue };
        let status = match code.chars().next() {
            Some('A') => "A",
            Some('D') => "D",
            _ => "M",
        };
        let (insertions, deletions) = counts.get(path).copied().unwrap_or((0, 0));
        files.push(DiffFile {
            path: path.to_string(),
            status: status.into(),
            insertions,
            deletions,
            untracked: false,
        });
    }
    files.sort_by(|a, b| a.path.cmp(&b.path));
    Ok(files)
}

/// Bestanden die tussen `from_sha` en `to_sha` (of de huidige werkmap)
/// veranderd zijn, inclusief nieuwe bestanden die nog niet getrackt zijn.
#[tauri::command(async)]
pub fn git_diff_files(
    cwd: String,
    from_sha: String,
    to_sha: Option<String>,
    state: State<FsRoots>,
) -> Result<Vec<DiffFile>, String> {
    let root = repo_root(&cwd, &state)?;
    let to = resolve_to(&root, to_sha.as_deref())?;
    tree_diff_files(&root, &from_sha, &to)
}

#[tauri::command(async)]
pub fn git_diff_stat(
    cwd: String,
    from_sha: String,
    to_sha: Option<String>,
    state: State<FsRoots>,
) -> Result<DiffStat, String> {
    let files = git_diff_files(cwd, from_sha, to_sha, state)?;
    Ok(DiffStat {
        files: files.len() as u32,
        insertions: files.iter().map(|f| f.insertions).sum(),
        deletions: files.iter().map(|f| f.deletions).sum(),
    })
}

/// Unified diff van één bestand (of alles als `path` leeg is).
#[tauri::command(async)]
pub fn git_diff_text(
    cwd: String,
    from_sha: String,
    to_sha: Option<String>,
    path: Option<String>,
    state: State<FsRoots>,
) -> Result<String, String> {
    let root = repo_root(&cwd, &state)?;
    let to = resolve_to(&root, to_sha.as_deref())?;
    let mut args: Vec<&str> = vec!["diff", "--no-color", "--no-renames", &from_sha, &to, "--"];
    if let Some(p) = path.as_deref().filter(|p| !p.is_empty()) {
        args.push(p);
    }
    let out = git_ok(&root, &args, None)?;
    Ok(cap(out))
}

fn cap(s: String) -> String {
    if s.len() <= MAX_DIFF_BYTES {
        return s;
    }
    let mut idx = MAX_DIFF_BYTES;
    while idx > 0 && !s.is_char_boundary(idx) {
        idx -= 1;
    }
    format!("{}\n…\n[diff afgekapt]", &s[..idx])
}

// ---- Terugdraaien --------------------------------------------------------

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RestorePlan {
    /// Bestanden die uit het checkpoint teruggezet worden.
    pub restore: Vec<String>,
    /// Bestanden die ná het checkpoint zijn ontstaan en dus VERDWIJNEN.
    pub delete: Vec<String>,
}

/// Wat zou een restore doen? Puur lezend, zodat de UI de gebruiker de exacte
/// lijst kan tonen vóór er iets gebeurt — met name welke bestanden verdwijnen.
#[tauri::command(async)]
pub fn git_restore_plan(
    cwd: String,
    sha: String,
    state: State<FsRoots>,
) -> Result<RestorePlan, String> {
    let root = repo_root(&cwd, &state)?;
    let (now_tree, _) = snapshot_tree(&root, "plan")?;
    plan_between(&root, &sha, &now_tree)
}

fn plan_between(root: &Path, sha: &str, now_tree: &str) -> Result<RestorePlan, String> {
    // Het checkpoint bevat ALLES (git add -A), dus een tree-tree-diff tegen een
    // verse snapshot geeft het volledige beeld — ook bestanden die nu untracked
    // zijn. `git diff` tegen de werkmap zou die missen.
    let out = git_ok(
        root,
        &["diff-tree", "-r", "--name-status", sha, now_tree],
        None,
    )?;
    let mut plan = RestorePlan {
        restore: Vec::new(),
        delete: Vec::new(),
    };
    for line in out.lines() {
        let mut parts = line.split('\t');
        let Some(status) = parts.next() else { continue };
        let Some(path) = parts.next() else { continue };
        match status.chars().next() {
            // Bestaat nu wél en in het checkpoint niet → weg bij terugdraaien.
            Some('A') => plan.delete.push(path.to_string()),
            // Gewijzigd, verwijderd of van type veranderd → terugzetten.
            Some('M') | Some('D') | Some('T') => plan.restore.push(path.to_string()),
            // Renames komen zonder -M niet voor, maar wees defensief.
            Some('R') => {
                if let Some(dest) = parts.next() {
                    plan.delete.push(dest.to_string());
                }
                plan.restore.push(path.to_string());
            }
            _ => {}
        }
    }
    plan.restore.sort();
    plan.delete.sort();
    Ok(plan)
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RestoreResult {
    pub restored: Vec<String>,
    pub deleted: Vec<String>,
    /// Checkpoint van vlak vóór het terugdraaien — undo van de undo.
    pub safety_sha: String,
}

/// Zet de werkmap terug naar `sha`. Geef `paths` mee om alleen die bestanden
/// terug te zetten.
///
/// Maakt ALTIJD eerst een eigen checkpoint, zodat terugdraaien zelf ook
/// omkeerbaar is. De aanroeper hoort de gebruiker eerst git_restore_plan te
/// tonen: deze functie verwijdert bestanden.
#[tauri::command(async)]
pub fn git_restore(
    cwd: String,
    sha: String,
    paths: Option<Vec<String>>,
    state: State<FsRoots>,
) -> Result<RestoreResult, String> {
    let root = repo_root(&cwd, &state)?;

    // 1. Veiligheidsnet onder het veiligheidsnet.
    let safety = git_checkpoint(
        cwd.clone(),
        format!("undo{}", now_secs()),
        "vóór terugdraaien".to_string(),
        state,
    )?;

    // 2. Bepaal wat er moet gebeuren, t.o.v. exact die snapshot.
    let full = plan_between(&root, &sha, &safety.tree)?;
    let (restore, delete) = match paths {
        Some(only) => {
            let want: std::collections::HashSet<&str> =
                only.iter().map(|s| s.as_str()).collect();
            (
                full.restore
                    .iter()
                    .filter(|p| want.contains(p.as_str()))
                    .cloned()
                    .collect::<Vec<_>>(),
                full.delete
                    .iter()
                    .filter(|p| want.contains(p.as_str()))
                    .cloned()
                    .collect::<Vec<_>>(),
            )
        }
        None => (full.restore, full.delete),
    };

    // 3. Terugzetten via een wegwerp-index, zodat de echte index en HEAD
    //    onaangeroerd blijven. `git checkout <sha> -- <paden>` herstelt inhoud
    //    én bestandsmodus.
    if !restore.is_empty() {
        let idx = temp_index(&root, "restore");
        let _ = std::fs::remove_file(&idx);
        for chunk in restore.chunks(200) {
            let mut args: Vec<&str> = vec!["checkout", &sha, "--"];
            args.extend(chunk.iter().map(|s| s.as_str()));
            git_ok(&root, &args, Some(&idx))?;
        }
        let _ = std::fs::remove_file(&idx);
    }

    // 4. Bestanden die ná het checkpoint zijn ontstaan weghalen.
    let mut deleted = Vec::new();
    for p in &delete {
        if std::fs::remove_file(root.join(p)).is_ok() {
            deleted.push(p.clone());
        }
    }

    Ok(RestoreResult {
        restored: restore,
        deleted,
        safety_sha: safety.sha,
    })
}

fn now_secs() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

// ---- Opruimen ------------------------------------------------------------

/// Verwijder checkpoint-refs ouder dan `keep_days`. De objecten zelf ruimt
/// gewone `git gc` daarna op, want ze zijn dan onbereikbaar.
#[tauri::command(async)]
pub fn git_prune_checkpoints(
    cwd: String,
    keep_days: u32,
    state: State<FsRoots>,
) -> Result<u32, String> {
    let root = repo_root(&cwd, &state)?;
    let listing = run_git(
        &root,
        &[
            "for-each-ref",
            "--format=%(refname) %(committerdate:unix)",
            CHECKPOINT_REF_PREFIX,
        ],
        None,
    )?;
    if !listing.ok {
        return Ok(0);
    }
    let cutoff = now_secs().saturating_sub(u64::from(keep_days) * 86_400);
    let mut removed = 0u32;
    for line in listing.stdout.lines() {
        let mut parts = line.split_whitespace();
        let Some(refname) = parts.next() else { continue };
        let ts: u64 = parts.next().and_then(|t| t.parse().ok()).unwrap_or(0);
        if ts >= cutoff {
            continue;
        }
        if run_git(&root, &["update-ref", "-d", refname], None)?.ok {
            removed += 1;
        }
    }
    Ok(removed)
}
