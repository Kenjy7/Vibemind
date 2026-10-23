mod git;
mod mcp;
mod runs;

use std::collections::{HashMap, HashSet};
use std::ffi::OsStr;
use std::fs;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::time::Duration;

use notify_debouncer_mini::notify::{self, RecommendedWatcher, RecursiveMode};
use notify_debouncer_mini::{new_debouncer, DebouncedEvent, Debouncer};
use parking_lot::Mutex;
use portable_pty::{native_pty_system, Child, CommandBuilder, MasterPty, PtySize};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, State};

struct PtySession {
    master: Box<dyn MasterPty + Send>,
    writer: Box<dyn Write + Send>,
    child: Box<dyn Child + Send + Sync>,
}

#[derive(Default)]
struct PtyState {
    sessions: Mutex<HashMap<String, PtySession>>,
}

// Welke Vibemind-gebruiker (Supabase user-id) is ingelogd. Bepaalt de map
// waarin credentials (secrets.env, accounts.json, login-dirs) leven, zodat
// meerdere gebruikers op één machine elkaars Claude/OpenAI-accounts nooit
// zien of gebruiken. None = legacy/globaal (vóór inloggen).
#[derive(Default)]
struct CredentialScope(Mutex<Option<String>>);

#[derive(Serialize)]
struct SpawnResult {
    id: String,
}

pub(crate) fn user_shell() -> String {
    #[cfg(windows)]
    {
        // PowerShell zit op elke moderne Windows. Power users kunnen overschrijven
        // met VIBEMIND_SHELL (bv. naar pwsh.exe of cmd.exe).
        std::env::var("VIBEMIND_SHELL")
            .ok()
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| "powershell.exe".to_string())
    }
    #[cfg(not(windows))]
    {
        std::env::var("SHELL")
            .ok()
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| "/bin/zsh".to_string())
    }
}

/// Bouw het shell-commando voor een nieuwe pane. Platform-afhankelijk: een
/// POSIX-login-shell op macOS/Linux, PowerShell (of cmd.exe) op Windows. Een
/// niet-leeg `command` wordt uitgevoerd waarna de shell interactief openblijft,
/// zodat agents (Claude Code, Aider, …) zich gedragen als in een echte terminal.
fn build_shell_command(trimmed: &str) -> CommandBuilder {
    #[cfg(not(windows))]
    {
        let mut cmd = CommandBuilder::new(user_shell());
        cmd.arg("-l");
        cmd.arg("-i");
        if !trimmed.is_empty() {
            cmd.arg("-c");
            cmd.arg(trimmed);
        }
        cmd
    }
    #[cfg(windows)]
    {
        let shell = user_shell();
        let lower = shell.to_lowercase();
        let is_powershell = lower.contains("powershell") || lower.contains("pwsh");
        let mut cmd = CommandBuilder::new(&shell);
        if is_powershell {
            cmd.arg("-NoLogo");
            // npm-shims als claude.ps1 worden op Windows Home standaard geblokkeerd
            // ("running scripts is disabled"). Bypass geldt alleen voor dit proces.
            cmd.arg("-ExecutionPolicy");
            cmd.arg("Bypass");
            if !trimmed.is_empty() {
                // -NoExit: voer het commando uit en blijf daarna interactief.
                cmd.arg("-NoExit");
                cmd.arg("-Command");
                cmd.arg(trimmed);
            }
        } else {
            // cmd.exe: /K voert uit en houdt het venster open.
            if !trimmed.is_empty() {
                cmd.arg("/K");
                cmd.arg(trimmed);
            }
        }
        cmd
    }
}

// Decode `pending` as UTF-8, returning whatever decodes cleanly. Trailing
// incomplete multi-byte sequences are left in `pending` for the next call;
// genuinely invalid bytes are replaced with U+FFFD and dropped. Without this,
// a multi-byte character split across two PTY reads would surface as garbage
// in the terminal (the lossy decoder replaces the partial bytes immediately).
fn drain_utf8(pending: &mut Vec<u8>) -> String {
    let mut out = String::new();
    loop {
        match std::str::from_utf8(pending) {
            Ok(s) => {
                out.push_str(s);
                pending.clear();
                return out;
            }
            Err(e) => {
                let valid_up_to = e.valid_up_to();
                if valid_up_to > 0 {
                    let valid = std::str::from_utf8(&pending[..valid_up_to])
                        .expect("valid_up_to is guaranteed valid by from_utf8 error");
                    out.push_str(valid);
                }
                match e.error_len() {
                    None => {
                        // Incomplete trailing sequence — keep tail for next read.
                        pending.drain(..valid_up_to);
                        return out;
                    }
                    Some(invalid_len) => {
                        out.push('\u{FFFD}');
                        pending.drain(..valid_up_to + invalid_len);
                    }
                }
            }
        }
    }
}

#[tauri::command]
fn spawn_pty(
    app: AppHandle,
    state: State<PtyState>,
    cwd: String,
    command: String,
    cols: u16,
    rows: u16,
) -> Result<SpawnResult, String> {
    let pty_system = native_pty_system();
    let pair = pty_system
        .openpty(PtySize {
            rows,
            cols,
            pixel_width: 0,
            pixel_height: 0,
        })
        .map_err(|e| format!("openpty: {e}"))?;

    let mut cmd = build_shell_command(command.trim());

    let resolved_cwd = if cwd.trim().is_empty() {
        dirs::home_dir().unwrap_or_else(|| std::env::current_dir().unwrap_or_default())
    } else {
        PathBuf::from(&cwd)
    };
    cmd.cwd(resolved_cwd);

    // Forward de relevante omgevingsvariabelen. Ontbrekende vars worden
    // overgeslagen, dus de Windows-namen schaden niets op macOS/Linux en
    // omgekeerd.
    for var in [
        // POSIX
        "HOME", "USER", "LOGNAME", "LANG", "LC_ALL", "PATH",
        // Windows-equivalenten + vars die veel programma's nodig hebben
        "USERPROFILE", "USERNAME", "HOMEDRIVE", "HOMEPATH", "SystemRoot",
        "SystemDrive", "ComSpec", "PATHEXT", "TEMP", "TMP", "APPDATA",
        "LOCALAPPDATA", "PROGRAMFILES", "PROGRAMDATA", "WINDIR",
    ] {
        if let Ok(v) = std::env::var(var) {
            cmd.env(var, v);
        }
    }
    cmd.env("TERM", "xterm-256color");
    cmd.env("COLORTERM", "truecolor");

    // Forward API keys the user set in-app (secrets.env) so spawned agents
    // (Claude Code, Aider, …) can authenticate. Read fresh so changes apply to
    // new panes without a restart. Namespaced account-keys (VIBEMIND_ACCOUNT__*)
    // blijven binnen — alleen de canonieke key van het actieve account gaat mee.
    if let Ok(path) = secrets_path(&app) {
        for (k, v) in read_secrets_map(&path) {
            if k.starts_with(ACCOUNT_KEY_PREFIX) {
                continue;
            }
            cmd.env(k, v);
        }
    }
    // Actief login-account → CLI naar de per-account config-dir wijzen, zodat
    // de juiste abonnement-credentials gebruikt worden. Onschadelijk voor
    // panes die de var niet kennen.
    for account in read_accounts(&app) {
        if account.active && account.kind == "login" {
            if let (Some(var), Ok(dir)) = (
                provider_config_dir_env(&account.provider),
                account_config_dir(&app, &account),
            ) {
                cmd.env(var, dir.to_string_lossy().to_string());
            }
        }
    }

    let child = pair
        .slave
        .spawn_command(cmd)
        .map_err(|e| format!("spawn_command: {e}"))?;
    let writer = pair
        .master
        .take_writer()
        .map_err(|e| format!("take_writer: {e}"))?;
    let mut reader = pair
        .master
        .try_clone_reader()
        .map_err(|e| format!("try_clone_reader: {e}"))?;

    let id = uuid::Uuid::new_v4().to_string();
    let data_event = format!("pty:{}:data", id);
    let exit_event = format!("pty:{}:exit", id);

    let session = PtySession {
        master: pair.master,
        writer,
        child,
    };
    state.sessions.lock().insert(id.clone(), session);

    let app_clone = app.clone();
    let id_for_thread = id.clone();
    std::thread::spawn(move || {
        let mut buf = [0u8; 8192];
        let mut pending: Vec<u8> = Vec::with_capacity(8192);
        loop {
            match reader.read(&mut buf) {
                Ok(0) => break,
                Ok(n) => {
                    pending.extend_from_slice(&buf[..n]);
                    let chunk = drain_utf8(&mut pending);
                    if chunk.is_empty() {
                        continue;
                    }
                    if app_clone.emit(&data_event, chunk).is_err() {
                        break;
                    }
                }
                Err(_) => break,
            }
        }
        let _ = app_clone.emit(&exit_event, ());
        let state: State<PtyState> = app_clone.state();
        state.sessions.lock().remove(&id_for_thread);
    });

    Ok(SpawnResult { id })
}

#[tauri::command]
fn write_pty(state: State<PtyState>, id: String, data: String) -> Result<(), String> {
    let mut sessions = state.sessions.lock();
    let session = sessions
        .get_mut(&id)
        .ok_or_else(|| "pty session not found".to_string())?;
    session
        .writer
        .write_all(data.as_bytes())
        .map_err(|e| e.to_string())?;
    session.writer.flush().map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
fn resize_pty(state: State<PtyState>, id: String, cols: u16, rows: u16) -> Result<(), String> {
    let sessions = state.sessions.lock();
    let session = sessions
        .get(&id)
        .ok_or_else(|| "pty session not found".to_string())?;
    session
        .master
        .resize(PtySize {
            rows,
            cols,
            pixel_width: 0,
            pixel_height: 0,
        })
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
fn kill_pty(state: State<PtyState>, id: String) -> Result<(), String> {
    let mut sessions = state.sessions.lock();
    if let Some(mut session) = sessions.remove(&id) {
        let _ = session.child.kill();
    }
    Ok(())
}

fn panes_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_config_dir()
        .map_err(|e| format!("app_config_dir: {e}"))?
        .join("panes");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

fn sanitize_pane_filename(id: &str) -> String {
    id.chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
        .take(64)
        .collect()
}

#[tauri::command]
fn save_pane_buffer(app: AppHandle, pane_id: String, content: String) -> Result<(), String> {
    let safe = sanitize_pane_filename(&pane_id);
    if safe.is_empty() {
        return Err("invalid pane id".into());
    }
    let dir = panes_dir(&app)?;
    let path = dir.join(format!("{safe}.txt"));
    let tmp = dir.join(format!(".{safe}.txt.tmp"));
    fs::write(&tmp, content).map_err(|e| e.to_string())?;
    fs::rename(&tmp, &path).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
fn clear_pane_buffer(app: AppHandle, pane_id: String) -> Result<(), String> {
    let safe = sanitize_pane_filename(&pane_id);
    if safe.is_empty() {
        return Ok(());
    }
    let path = panes_dir(&app)?.join(format!("{safe}.txt"));
    if path.exists() {
        fs::remove_file(&path).map_err(|e| e.to_string())?;
    }
    Ok(())
}

// Wis álle scrollback-buffers. Gebruikt wanneer een andere gebruiker inlogt:
// buffers kunnen gevoelige terminal-output van de vorige gebruiker bevatten.
#[tauri::command]
fn clear_all_pane_buffers(app: AppHandle) -> Result<(), String> {
    let dir = panes_dir(&app)?;
    fs::remove_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(())
}

fn tasks_file(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_config_dir()
        .map_err(|e| format!("app_config_dir: {e}"))?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join("tasks.json"))
}

// Acquire an exclusive lock on a sibling .lock file. Held until the returned
// File is dropped. Shared with src/bin/vibemind-mcp.rs (intentionally
// duplicated there to keep that binary dep-light from this lib).
fn acquire_tasks_lock(dir: &std::path::Path) -> Result<std::fs::File, String> {
    use fs2::FileExt;
    let lock_path = dir.join("tasks.json.lock");
    let file = std::fs::OpenOptions::new()
        .write(true)
        .create(true)
        .truncate(true)
        .open(&lock_path)
        .map_err(|e| format!("open lock: {e}"))?;
    file.lock_exclusive().map_err(|e| format!("flock: {e}"))?;
    Ok(file)
}

fn presets_file(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_config_dir()
        .map_err(|e| format!("app_config_dir: {e}"))?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join("presets.json"))
}

#[tauri::command]
fn load_presets(app: AppHandle) -> Result<serde_json::Value, String> {
    let path = presets_file(&app)?;
    if !path.exists() {
        return Ok(serde_json::json!([]));
    }
    let raw = std::fs::read_to_string(&path).map_err(|e| e.to_string())?;
    let v: serde_json::Value = serde_json::from_str(&raw).map_err(|e| e.to_string())?;
    Ok(v)
}

#[tauri::command]
fn save_presets(app: AppHandle, presets: serde_json::Value) -> Result<(), String> {
    let path = presets_file(&app)?;
    let raw = serde_json::to_string_pretty(&presets).map_err(|e| e.to_string())?;
    let tmp = path.with_extension("json.tmp");
    std::fs::write(&tmp, raw).map_err(|e| e.to_string())?;
    std::fs::rename(&tmp, &path).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
fn load_tasks(app: AppHandle) -> Result<serde_json::Value, String> {
    let path = tasks_file(&app)?;
    if !path.exists() {
        return Ok(serde_json::json!([]));
    }
    let raw = std::fs::read_to_string(&path).map_err(|e| e.to_string())?;
    let v: serde_json::Value = serde_json::from_str(&raw).map_err(|e| e.to_string())?;
    Ok(v)
}

#[tauri::command]
fn save_tasks(app: AppHandle, tasks: serde_json::Value) -> Result<(), String> {
    let path = tasks_file(&app)?;
    let dir = path.parent().ok_or_else(|| "no parent dir".to_string())?;
    let _lock = acquire_tasks_lock(dir)?;
    let raw = serde_json::to_string_pretty(&tasks).map_err(|e| e.to_string())?;
    let tmp = path.with_extension("json.tmp");
    std::fs::write(&tmp, raw).map_err(|e| e.to_string())?;
    std::fs::rename(&tmp, &path).map_err(|e| e.to_string())?;
    Ok(())
}

// ---- Project file explorer ----------------------------------------------
// Lets the user browse and edit the files of a workspace folder from inside
// the app. Lazy: read_dir returns one level so big trees (node_modules) only
// load on expand.
//
// Security: read_dir/read_text_file/write_text_file krijgen een rauw pad van de
// renderer. Zonder scoping zou een bug (of XSS) in de webview elk bestand op de
// schijf kunnen lezen én OVERSCHRIJVEN. Daarom houden we een allowlist van
// workspace-roots bij (geregistreerd door de frontend via register_fs_roots) en
// weigeren we elk pad dat — na canonicalisatie, dus inclusief symlink- en
// `..`-resolutie — niet onder een van die roots valt.

#[derive(Default)]
pub(crate) struct FsRoots {
    pub(crate) roots: Mutex<HashSet<PathBuf>>,
}

#[derive(Serialize)]
struct FsEntry {
    name: String,
    path: String,
    is_dir: bool,
}

/// Registreer de toegestane workspace-roots. De frontend roept dit aan met de
/// cwd van elke workspace; alleen bestanden binnen deze mappen mogen door de
/// fs-commands gelezen/geschreven worden.
#[tauri::command]
fn register_fs_roots(roots: Vec<String>, state: State<FsRoots>) -> Result<(), String> {
    let mut set = state.roots.lock();
    for r in roots {
        if r.trim().is_empty() {
            continue;
        }
        // Canonicaliseer zodat symlinks/`..` opgelost zijn; sla niet-bestaande
        // roots over (een workspace kan naar een verwijderde map wijzen).
        if let Ok(canon) = std::fs::canonicalize(&r) {
            set.insert(canon);
        }
    }
    Ok(())
}

/// Canonicaliseer `path` en verifieer dat het onder een geregistreerde root
/// valt. Voor een nog-niet-bestaand bestand (write naar een nieuw bestand)
/// canonicaliseren we de parent en hangen we de bestandsnaam er weer aan.
pub(crate) fn resolve_within_roots(
    path: &str,
    state: &State<FsRoots>,
) -> Result<PathBuf, String> {
    let requested = Path::new(path);
    let canon = match std::fs::canonicalize(requested) {
        Ok(c) => c,
        Err(_) => {
            let parent = requested
                .parent()
                .filter(|p| !p.as_os_str().is_empty())
                .ok_or_else(|| "ongeldig pad".to_string())?;
            let file = requested
                .file_name()
                .ok_or_else(|| "ongeldig pad".to_string())?;
            std::fs::canonicalize(parent)
                .map_err(|e| e.to_string())?
                .join(file)
        }
    };
    let set = state.roots.lock();
    if set.is_empty() {
        return Err("geen workspace-root geregistreerd".to_string());
    }
    if set.iter().any(|root| canon.starts_with(root)) {
        Ok(canon)
    } else {
        Err(format!(
            "pad buiten toegestane workspace-roots: {}",
            canon.display()
        ))
    }
}

#[tauri::command]
fn read_dir(path: String, state: State<FsRoots>) -> Result<Vec<FsEntry>, String> {
    let dir = resolve_within_roots(&path, &state)?;
    let mut entries: Vec<FsEntry> = std::fs::read_dir(&dir)
        .map_err(|e| e.to_string())?
        .filter_map(|e| e.ok())
        .map(|e| {
            let p = e.path();
            FsEntry {
                name: e.file_name().to_string_lossy().to_string(),
                path: p.to_string_lossy().to_string(),
                is_dir: p.is_dir(),
            }
        })
        .collect();
    // Folders first, then files; alphabetical (case-insensitive) within each.
    entries.sort_by(|a, b| {
        b.is_dir
            .cmp(&a.is_dir)
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });
    Ok(entries)
}

#[tauri::command]
fn read_text_file(path: String, state: State<FsRoots>) -> Result<String, String> {
    let file = resolve_within_roots(&path, &state)?;
    std::fs::read_to_string(&file).map_err(|e| e.to_string())
}

#[tauri::command]
fn write_text_file(path: String, content: String, state: State<FsRoots>) -> Result<(), String> {
    let file = resolve_within_roots(&path, &state)?;
    std::fs::write(&file, content).map_err(|e| e.to_string())
}

fn state_file(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_config_dir()
        .map_err(|e| format!("app_config_dir: {e}"))?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join("vibemind.json"))
}

#[tauri::command]
fn load_state(app: AppHandle) -> Result<serde_json::Value, String> {
    let path = state_file(&app)?;
    if !path.exists() {
        return Ok(serde_json::Value::Null);
    }
    let raw = std::fs::read_to_string(&path).map_err(|e| e.to_string())?;
    let v: serde_json::Value = serde_json::from_str(&raw).map_err(|e| e.to_string())?;
    Ok(v)
}

#[tauri::command]
fn save_state(app: AppHandle, state: serde_json::Value) -> Result<(), String> {
    let path = state_file(&app)?;
    let raw = serde_json::to_string_pretty(&state).map_err(|e| e.to_string())?;
    // Atomic write: serialize to a sibling tmp file then rename over the target.
    // Without this, a crash mid-write would corrupt vibemind.json and we'd lose
    // all workspaces/panes on next launch.
    let tmp = path.with_extension("json.tmp");
    std::fs::write(&tmp, raw).map_err(|e| e.to_string())?;
    std::fs::rename(&tmp, &path).map_err(|e| e.to_string())?;
    Ok(())
}

// ---- Skills storage (one markdown file per skill in <config>/skills/) ----

#[derive(Serialize, Deserialize, Debug, Clone)]
struct SkillData {
    id: String,
    name: String,
    description: String,
    body: String,
    category: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    badge: Option<String>,
    // Tags overleefden de schijf-round-trip niet: serialize/parse kenden ze niet,
    // dus het tag-vocabulaire uit src/types.ts bestond alleen in het geheugen.
    // Vec<String> en niet een enum: het vocabulaire hoort in de frontend, en die
    // filtert onbekende waarden bij het inlezen.
    #[serde(skip_serializing_if = "Vec::is_empty", default)]
    tags: Vec<String>,
}

fn skills_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_config_dir()
        .map_err(|e| format!("app_config_dir: {e}"))?
        .join("skills");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

fn sanitize_filename(id: &str) -> String {
    let cleaned: String = id
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
        .collect();
    let truncated: String = cleaned.chars().take(80).collect();
    if truncated.is_empty() {
        "skill".to_string()
    } else {
        truncated
    }
}

fn yaml_needs_quoting(v: &str) -> bool {
    v.is_empty()
        || v.contains('\n')
        || v.contains(':')
        || v.contains('#')
        || v.starts_with(' ')
        || v.ends_with(' ')
        || v.starts_with('"')
        || v.starts_with('\'')
        || v.starts_with('-')
}

fn yaml_quote(v: &str) -> String {
    if yaml_needs_quoting(v) {
        let escaped = v
            .replace('\\', "\\\\")
            .replace('"', "\\\"")
            .replace('\n', "\\n");
        format!("\"{escaped}\"")
    } else {
        v.to_string()
    }
}

fn yaml_unquote(v: &str) -> String {
    let trimmed = v.trim();
    if trimmed.len() >= 2 && trimmed.starts_with('"') && trimmed.ends_with('"') {
        let inner = &trimmed[1..trimmed.len() - 1];
        let mut out = String::with_capacity(inner.len());
        let mut chars = inner.chars();
        while let Some(c) = chars.next() {
            if c == '\\' {
                match chars.next() {
                    Some('n') => out.push('\n'),
                    Some('"') => out.push('"'),
                    Some('\\') => out.push('\\'),
                    Some(other) => out.push(other),
                    None => break,
                }
            } else {
                out.push(c);
            }
        }
        out
    } else {
        trimmed.to_string()
    }
}

fn serialize_skill(skill: &SkillData) -> String {
    let mut out = String::new();
    out.push_str("---\n");
    out.push_str(&format!("name: {}\n", yaml_quote(&skill.name)));
    out.push_str(&format!(
        "description: {}\n",
        yaml_quote(&skill.description)
    ));
    out.push_str(&format!("category: {}\n", yaml_quote(&skill.category)));
    if let Some(badge) = &skill.badge {
        if !badge.is_empty() {
            out.push_str(&format!("badge: {}\n", yaml_quote(badge)));
        }
    }
    if !skill.tags.is_empty() {
        // YAML flow-sequence: tags: [a, b, c]
        let list = skill
            .tags
            .iter()
            .map(|t| yaml_quote(t))
            .collect::<Vec<_>>()
            .join(", ");
        out.push_str(&format!("tags: [{list}]\n"));
    }
    out.push_str("---\n\n");
    out.push_str(&skill.body);
    if !skill.body.ends_with('\n') {
        out.push('\n');
    }
    out
}

fn parse_skill_file(path: &Path) -> Result<SkillData, String> {
    let raw = fs::read_to_string(path).map_err(|e| e.to_string())?;
    let id = path
        .file_stem()
        .and_then(|s| s.to_str())
        .ok_or_else(|| "invalid filename".to_string())?
        .to_string();

    let mut name = id.clone();
    let mut description = String::new();
    let mut category = "Custom".to_string();
    let mut badge: Option<String> = None;
    let mut tags: Vec<String> = Vec::new();
    let body: String;

    if let Some(after_open) = raw.strip_prefix("---\n") {
        if let Some(end_idx) = after_open.find("\n---") {
            let header = &after_open[..end_idx];
            let rest = &after_open[end_idx + "\n---".len()..];
            let rest = rest.strip_prefix('\n').unwrap_or(rest);
            body = rest.trim_start_matches('\n').to_string();
            for line in header.lines() {
                if let Some((k, v)) = line.split_once(':') {
                    let key = k.trim();
                    let value = yaml_unquote(v);
                    match key {
                        "name" => name = value,
                        "description" => description = value,
                        "category" => category = value,
                        "badge" => {
                            if !value.is_empty() {
                                badge = Some(value);
                            }
                        }
                        "tags" => tags = parse_tag_list(&value),
                        _ => {}
                    }
                }
            }
        } else {
            body = raw;
        }
    } else {
        body = raw;
    }

    Ok(SkillData {
        id,
        name,
        description,
        body,
        category,
        badge,
        tags,
    })
}

/// `[a, b, c]` of `a, b, c` naar losse tags. Leeg eruit.
fn parse_tag_list(value: &str) -> Vec<String> {
    value
        .trim()
        .trim_start_matches('[')
        .trim_end_matches(']')
        .split(',')
        .map(|t| yaml_unquote(t))
        .filter(|t| !t.is_empty())
        .collect()
}

#[tauri::command]
fn list_skills(app: AppHandle) -> Result<Vec<SkillData>, String> {
    let dir = skills_dir(&app)?;
    let mut skills = Vec::new();
    let entries = match fs::read_dir(&dir) {
        Ok(e) => e,
        Err(_) => return Ok(skills),
    };
    for entry in entries {
        let entry = match entry {
            Ok(e) => e,
            Err(_) => continue,
        };
        let path = entry.path();
        if path.extension().and_then(|s| s.to_str()) != Some("md") {
            continue;
        }
        match parse_skill_file(&path) {
            Ok(s) => skills.push(s),
            Err(e) => eprintln!("vibemind: skipping skill {:?}: {}", path, e),
        }
    }
    Ok(skills)
}

#[tauri::command]
fn save_skill(app: AppHandle, skill: SkillData) -> Result<(), String> {
    let dir = skills_dir(&app)?;
    let filename = sanitize_filename(&skill.id);
    let path = dir.join(format!("{filename}.md"));
    let tmp = dir.join(format!(".{filename}.md.tmp"));
    let raw = serialize_skill(&skill);
    fs::write(&tmp, raw).map_err(|e| e.to_string())?;
    fs::rename(&tmp, &path).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
fn delete_skill(app: AppHandle, id: String) -> Result<(), String> {
    let dir = skills_dir(&app)?;
    let filename = sanitize_filename(&id);
    let path = dir.join(format!("{filename}.md"));
    if path.exists() {
        fs::remove_file(&path).map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn clear_skills(app: AppHandle) -> Result<(), String> {
    let dir = skills_dir(&app)?;
    let entries = match fs::read_dir(&dir) {
        Ok(e) => e,
        Err(_) => return Ok(()),
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.extension().and_then(|s| s.to_str()) == Some("md") {
            let _ = fs::remove_file(&path);
        }
    }
    Ok(())
}

// ---------------------------------------------------------------------------
// Whisper transcription (OpenAI API)
// ---------------------------------------------------------------------------
// Frontend records audio with MediaRecorder, ships raw bytes here, we POST to
// the Whisper endpoint with the OPENAI_API_KEY from the shell env. Key never
// touches the renderer process.

#[tauri::command]
async fn transcribe_audio(
    app: AppHandle,
    audio: Vec<u8>,
    mime_type: String,
) -> Result<String, String> {
    // Vers uit secrets.env zodat een account-switch direct doorwerkt; het
    // proces-env (geladen bij start) blijft de fallback.
    let api_key = secrets_path(&app)
        .ok()
        .and_then(|p| read_secrets_map(&p).get("OPENAI_API_KEY").cloned())
        .or_else(|| std::env::var("OPENAI_API_KEY").ok())
        .ok_or_else(|| {
            "OPENAI_API_KEY niet gevonden. Stel een OpenAI API-key in via \
             Instellingen → API-keys & accounts."
                .to_string()
        })?;

    let extension = match mime_type.as_str() {
        s if s.starts_with("audio/webm") => "webm",
        s if s.starts_with("audio/mp4") => "mp4",
        s if s.starts_with("audio/mpeg") => "mp3",
        s if s.starts_with("audio/wav") => "wav",
        s if s.starts_with("audio/ogg") => "ogg",
        _ => "webm",
    };
    let filename = format!("audio.{extension}");

    let part = reqwest::multipart::Part::bytes(audio)
        .file_name(filename)
        .mime_str(&mime_type)
        .map_err(|e| format!("multipart mime: {e}"))?;

    let form = reqwest::multipart::Form::new()
        .part("file", part)
        .text("model", "whisper-1");

    let client = reqwest::Client::new();
    let resp = client
        .post("https://api.openai.com/v1/audio/transcriptions")
        .bearer_auth(api_key)
        .multipart(form)
        .send()
        .await
        .map_err(|e| format!("Whisper request faalde: {e}"))?;

    let status = resp.status();
    if !status.is_success() {
        let body = resp.text().await.unwrap_or_default();
        return Err(format!("Whisper API {status}: {body}"));
    }

    #[derive(serde::Deserialize)]
    struct WhisperResp {
        text: String,
    }
    let parsed: WhisperResp = resp
        .json()
        .await
        .map_err(|e| format!("kon Whisper response niet parsen: {e}"))?;
    Ok(parsed.text)
}

// ---------------------------------------------------------------------------
// OAuth callback listener
// ---------------------------------------------------------------------------
// Supabase redirects the browser to http://localhost:47123/auth/callback after
// a successful GitHub login (PKCE flow). We run a single-shot HTTP listener,
// extract the `code` query param, emit it to the frontend, and respond with a
// "you can close this tab" page.

const OAUTH_PORT: u16 = 47123;
const OAUTH_TIMEOUT_SECS: u64 = 180;

#[tauri::command]
fn start_oauth_listener(app: AppHandle) -> Result<u16, String> {
    use tiny_http::{Response, Server};

    let server = Server::http(format!("127.0.0.1:{OAUTH_PORT}"))
        .map_err(|e| format!("could not bind oauth listener: {e}"))?;
    let app_clone = app.clone();
    std::thread::spawn(move || {
        let deadline = std::time::Instant::now()
            + std::time::Duration::from_secs(OAUTH_TIMEOUT_SECS);
        loop {
            let remaining = deadline.saturating_duration_since(std::time::Instant::now());
            if remaining.is_zero() {
                let _ = app_clone.emit("oauth:timeout", ());
                break;
            }
            let request = match server.recv_timeout(remaining) {
                Ok(Some(req)) => req,
                Ok(None) => continue,
                Err(_) => break,
            };

            let url = request.url().to_string();
            let (code, error) = parse_callback_params(&url);

            let body = if code.is_some() {
                "<html><body style='font:14px system-ui;padding:32px;color:#333'>\
                <h2>Vibemind login complete</h2>\
                <p>You can close this tab and return to the app.</p>\
                <script>window.close()</script>\
                </body></html>"
            } else {
                "<html><body style='font:14px system-ui;padding:32px;color:#c00'>\
                <h2>Vibemind login failed</h2>\
                <p>No code returned. Try again from the app.</p>\
                </body></html>"
            };
            let _ = request.respond(
                Response::from_string(body)
                    .with_header(
                        "Content-Type: text/html; charset=utf-8"
                            .parse::<tiny_http::Header>()
                            .unwrap(),
                    ),
            );

            if let Some(c) = code {
                let _ = app_clone.emit("oauth:code", c);
                break;
            }
            if let Some(e) = error {
                let _ = app_clone.emit("oauth:error", e);
                break;
            }
        }
        // tiny_http drops the listener here
        drop(server);
    });

    Ok(OAUTH_PORT)
}

fn parse_callback_params(url: &str) -> (Option<String>, Option<String>) {
    // url is like "/auth/callback?code=...&state=..." or with error params.
    let q = match url.split_once('?') {
        Some((_, q)) => q,
        None => return (None, None),
    };
    let mut code = None;
    let mut error = None;
    for pair in q.split('&') {
        let mut kv = pair.splitn(2, '=');
        let k = kv.next().unwrap_or("");
        let v = kv.next().unwrap_or("");
        let v = urlencoding_decode(v);
        match k {
            "code" => code = Some(v),
            "error" | "error_description" => error = Some(v),
            _ => {}
        }
    }
    (code, error)
}

fn urlencoding_decode(s: &str) -> String {
    // Tiny URL-decoder: handles %XX and '+' -> ' '. Good enough for OAuth params.
    let bytes = s.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        match bytes[i] {
            b'+' => {
                out.push(b' ');
                i += 1;
            }
            b'%' if i + 2 < bytes.len() => {
                let hex = std::str::from_utf8(&bytes[i + 1..i + 3]).unwrap_or("");
                if let Ok(b) = u8::from_str_radix(hex, 16) {
                    out.push(b);
                    i += 3;
                } else {
                    out.push(bytes[i]);
                    i += 1;
                }
            }
            b => {
                out.push(b);
                i += 1;
            }
        }
    }
    String::from_utf8_lossy(&out).into_owned()
}

// Watch the app config dir for external mutations to tasks.json (e.g. from
// vibemind-mcp). On any change, emit "tasks:changed" so the GUI can refresh
// its in-memory store. The debouncer collapses bursts (a typical save fires
// 2-3 fs events for the tmp-write + rename pair).
fn start_tasks_watcher(
    app: &AppHandle,
) -> Result<Debouncer<RecommendedWatcher>, String> {
    let dir = app
        .path()
        .app_config_dir()
        .map_err(|e| format!("app_config_dir: {e}"))?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;

    let app_for_cb = app.clone();
    let mut debouncer = new_debouncer(
        Duration::from_millis(200),
        move |result: Result<Vec<DebouncedEvent>, notify::Error>| {
            let events = match result {
                Ok(e) => e,
                Err(_) => return,
            };
            let touches_tasks = events.iter().any(|e| {
                e.path.file_name() == Some(OsStr::new("tasks.json"))
            });
            if touches_tasks {
                let _ = app_for_cb.emit("tasks:changed", ());
            }
        },
    )
    .map_err(|e| format!("new_debouncer: {e}"))?;

    debouncer
        .watcher()
        .watch(&dir, RecursiveMode::NonRecursive)
        .map_err(|e| format!("watch: {e}"))?;

    Ok(debouncer)
}

// Load .env from the project root or src-tauri/ (works during `tauri dev`).
// Bundled .app builds don't start from the project dir, so we also load from
// the per-user secrets file at <app_config>/secrets.env once the AppHandle
// is available (see load_secrets_env below).
fn load_dotenv() {
    if dotenvy::dotenv().is_ok() {
        return;
    }
    let _ = dotenvy::from_filename("../.env");
}

fn load_secrets_env(app: &AppHandle) {
    let dir = match app.path().app_config_dir() {
        Ok(d) => d,
        Err(_) => return,
    };
    let _ = std::fs::create_dir_all(&dir);
    let path = dir.join("secrets.env");
    if path.exists() {
        let _ = dotenvy::from_path(&path);
    }
}

// Basismap voor credentials: per ingelogde gebruiker (users/<id>/) zodra de
// scope gezet is via set_credential_scope, anders de legacy globale map.
fn credentials_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let base = app
        .path()
        .app_config_dir()
        .map_err(|e| format!("app_config_dir: {e}"))?;
    let scope = app.state::<CredentialScope>().0.lock().clone();
    let dir = match scope {
        Some(uid) => base.join("users").join(uid),
        None => base,
    };
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

fn sanitize_scope_id(user_id: &str) -> Option<String> {
    let cleaned: String = user_id
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
        .collect();
    if cleaned.is_empty() {
        None
    } else {
        Some(cleaned)
    }
}

// Zet (of wis, bij None) de credential-scope voor de ingelogde gebruiker.
// Migreert eenmalig de oude globale opslag naar de map van de eerste
// gebruiker die inlogt — tot nu toe was de machine effectief één gebruiker.
#[tauri::command]
fn set_credential_scope(app: AppHandle, user_id: Option<String>) -> Result<(), String> {
    let sanitized = user_id.as_deref().and_then(sanitize_scope_id);
    if let Some(uid) = &sanitized {
        let base = app
            .path()
            .app_config_dir()
            .map_err(|e| format!("app_config_dir: {e}"))?;
        let user_dir = base.join("users").join(uid);
        std::fs::create_dir_all(&user_dir).map_err(|e| e.to_string())?;
        for name in ["secrets.env", "accounts.json", "accounts"] {
            let legacy = base.join(name);
            let target = user_dir.join(name);
            if legacy.exists() && !target.exists() {
                if let Err(e) = std::fs::rename(&legacy, &target) {
                    eprintln!("vibemind: credential-migratie {name} mislukt: {e}");
                }
            }
        }
    }
    *app.state::<CredentialScope>().0.lock() = sanitized;
    Ok(())
}

fn secrets_path(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(credentials_dir(app)?.join("secrets.env"))
}

// Parse secrets.env (KEY=VALUE lines) into a map. Used both to forward keys to
// spawned agents and to edit them from the UI.
fn read_secrets_map(path: &std::path::Path) -> std::collections::BTreeMap<String, String> {
    let mut map = std::collections::BTreeMap::new();
    if let Ok(raw) = std::fs::read_to_string(path) {
        for line in raw.lines() {
            let line = line.trim();
            if line.is_empty() || line.starts_with('#') {
                continue;
            }
            if let Some((k, v)) = line.split_once('=') {
                map.insert(k.trim().to_string(), v.trim().to_string());
            }
        }
    }
    map
}

// Key names present in secrets.env (values are never sent to the UI).
#[tauri::command]
fn list_secret_keys(app: AppHandle) -> Result<Vec<String>, String> {
    let path = secrets_path(&app)?;
    Ok(read_secrets_map(&path).into_keys().collect())
}

fn write_secrets_map(
    path: &std::path::Path,
    map: &std::collections::BTreeMap<String, String>,
) -> Result<(), String> {
    let mut out = String::from("# Vibemind secrets — beheerd via de app.\n");
    for (k, v) in map {
        out.push_str(&format!("{k}={v}\n"));
    }
    std::fs::write(path, out).map_err(|e| e.to_string())
}

// Upsert (or remove, if value is empty) a secret. Takes effect for newly
// spawned panes immediately (spawn_pty reads the file fresh).
#[tauri::command]
fn set_secret(app: AppHandle, key: String, value: String) -> Result<(), String> {
    let key = key.trim().to_string();
    if key.is_empty() {
        return Err("lege sleutel".into());
    }
    let path = secrets_path(&app)?;
    let mut map = read_secrets_map(&path);
    if value.trim().is_empty() {
        map.remove(&key);
    } else {
        map.insert(key, value.trim().to_string());
    }
    write_secrets_map(&path, &map)?;
    // Houd het actieve account in sync wanneer de canonieke key via de legacy
    // flow (Onboarding) wordt gezet — reconcile doet de rest bij list_accounts.
    Ok(())
}

// ---------------------------------------------------------------------------
// Provider-accounts (meerdere API-keys / logins per provider)
// ---------------------------------------------------------------------------
// Metadata in <app_config>/accounts.json; key-VALUES blijven in secrets.env
// onder namespaced sleutels VIBEMIND_ACCOUNT__<id>. Invariant: de canonieke
// env var (ANTHROPIC_API_KEY, …) weerspiegelt altijd het actieve account —
// bij een actief login-account wordt de canonieke key juist verwijderd zodat
// de CLI de abonnement-login gebruikt i.p.v. de key.

const ACCOUNT_KEY_PREFIX: &str = "VIBEMIND_ACCOUNT__";

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct Account {
    id: String,
    provider: String,
    label: String,
    /// "api-key" of "login"
    kind: String,
    active: bool,
    /// Berekend bij list_accounts (namespaced key aanwezig); niet gezaghebbend
    /// in accounts.json.
    #[serde(default)]
    has_key: bool,
}

#[derive(Serialize, Deserialize, Default)]
struct AccountsFile {
    version: u32,
    accounts: Vec<Account>,
}

const ACCOUNT_PROVIDERS: [&str; 3] = ["anthropic", "openai", "deepseek"];

fn provider_canonical_env(provider: &str) -> Option<&'static str> {
    match provider {
        "anthropic" => Some("ANTHROPIC_API_KEY"),
        "openai" => Some("OPENAI_API_KEY"),
        "deepseek" => Some("DEEPSEEK_API_KEY"),
        _ => None,
    }
}

// Env var waarmee de CLI van deze provider naar een per-account config-dir
// wijst (abonnement-logins).
fn provider_config_dir_env(provider: &str) -> Option<&'static str> {
    match provider {
        "anthropic" => Some("CLAUDE_CONFIG_DIR"),
        "openai" => Some("CODEX_HOME"),
        _ => None,
    }
}

fn accounts_path(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(credentials_dir(app)?.join("accounts.json"))
}

fn read_accounts(app: &AppHandle) -> Vec<Account> {
    let path = match accounts_path(app) {
        Ok(p) => p,
        Err(_) => return Vec::new(),
    };
    std::fs::read_to_string(&path)
        .ok()
        .and_then(|raw| serde_json::from_str::<AccountsFile>(&raw).ok())
        .map(|f| f.accounts)
        .unwrap_or_default()
}

fn write_accounts(app: &AppHandle, accounts: &[Account]) -> Result<(), String> {
    let path = accounts_path(app)?;
    let file = AccountsFile {
        version: 1,
        accounts: accounts.to_vec(),
    };
    let raw = serde_json::to_string_pretty(&file).map_err(|e| e.to_string())?;
    let tmp = path.with_extension("json.tmp");
    std::fs::write(&tmp, raw).map_err(|e| e.to_string())?;
    std::fs::rename(&tmp, &path).map_err(|e| e.to_string())?;
    Ok(())
}

// Per-account config-dir voor login-accounts (credentials van `claude` /
// `codex` persisteren hier, zodat wisselen = andere dir exporteren).
fn account_config_dir(app: &AppHandle, account: &Account) -> Result<PathBuf, String> {
    let dir = credentials_dir(app)?
        .join("accounts")
        .join(&account.provider)
        .join(&account.id);
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

fn namespaced_key(id: &str) -> String {
    format!("{ACCOUNT_KEY_PREFIX}{id}")
}

// Herstel de invariant: canonieke key = key van het actieve account, of
// verwijderd bij een actief login-account / ontbrekende key.
fn mirror_active_account(
    secrets: &mut std::collections::BTreeMap<String, String>,
    account: &Account,
) {
    let Some(canon) = provider_canonical_env(&account.provider) else {
        return;
    };
    if account.kind == "login" {
        secrets.remove(canon);
        return;
    }
    match secrets.get(&namespaced_key(&account.id)).cloned() {
        Some(v) => {
            secrets.insert(canon.to_string(), v);
        }
        None => {
            secrets.remove(canon);
        }
    }
}

// Idempotente migratie/sync, lazy aangeroepen vanuit list_accounts:
// 1. Canonieke key zonder accounts voor die provider → wordt "Account 1".
// 2. Canonieke key gewijzigd buiten de accounts-flow om (Onboarding /
//    set_secret) → sync naar de namespaced kopie van het actieve account.
fn reconcile_accounts(app: &AppHandle) -> Result<Vec<Account>, String> {
    let mut accounts = read_accounts(app);
    let secrets_file = secrets_path(app)?;
    let mut secrets = read_secrets_map(&secrets_file);
    let mut accounts_dirty = false;
    let mut secrets_dirty = false;

    for provider in ACCOUNT_PROVIDERS {
        let Some(canon) = provider_canonical_env(provider) else {
            continue;
        };
        let canon_value = secrets.get(canon).cloned();
        let has_any = accounts.iter().any(|a| a.provider == provider);

        if let Some(value) = canon_value {
            if !has_any {
                let account = Account {
                    id: uuid::Uuid::new_v4().to_string(),
                    provider: provider.to_string(),
                    label: "Account 1".to_string(),
                    kind: "api-key".to_string(),
                    active: true,
                    has_key: true,
                };
                secrets.insert(namespaced_key(&account.id), value);
                accounts.push(account);
                accounts_dirty = true;
                secrets_dirty = true;
            } else if let Some(active) = accounts
                .iter()
                .find(|a| a.provider == provider && a.active && a.kind == "api-key")
            {
                let ns = namespaced_key(&active.id);
                if secrets.get(&ns) != Some(&value) {
                    secrets.insert(ns, value);
                    secrets_dirty = true;
                }
            }
        }
    }

    if accounts_dirty {
        write_accounts(app, &accounts)?;
    }
    if secrets_dirty {
        write_secrets_map(&secrets_file, &secrets)?;
    }
    Ok(accounts)
}

fn with_has_key(
    mut accounts: Vec<Account>,
    secrets: &std::collections::BTreeMap<String, String>,
) -> Vec<Account> {
    for a in &mut accounts {
        a.has_key = secrets.contains_key(&namespaced_key(&a.id));
    }
    accounts
}

#[tauri::command]
fn list_accounts(app: AppHandle) -> Result<Vec<Account>, String> {
    let accounts = reconcile_accounts(&app)?;
    let secrets = read_secrets_map(&secrets_path(&app)?);
    Ok(with_has_key(accounts, &secrets))
}

#[tauri::command]
fn add_account(
    app: AppHandle,
    provider: String,
    label: String,
    kind: String,
) -> Result<Account, String> {
    if provider_canonical_env(&provider).is_none() {
        return Err(format!("onbekende provider: {provider}"));
    }
    if kind != "api-key" && kind != "login" {
        return Err(format!("onbekend account-type: {kind}"));
    }
    let label = label.trim();
    if label.is_empty() {
        return Err("lege naam".into());
    }
    let mut accounts = reconcile_accounts(&app)?;
    let first_of_provider = !accounts.iter().any(|a| a.provider == provider);
    let account = Account {
        id: uuid::Uuid::new_v4().to_string(),
        provider,
        label: label.to_string(),
        kind,
        active: first_of_provider,
        has_key: false,
    };
    if account.kind == "login" {
        account_config_dir(&app, &account)?;
    }
    if account.active {
        let secrets_file = secrets_path(&app)?;
        let mut secrets = read_secrets_map(&secrets_file);
        mirror_active_account(&mut secrets, &account);
        write_secrets_map(&secrets_file, &secrets)?;
    }
    accounts.push(account.clone());
    write_accounts(&app, &accounts)?;
    Ok(account)
}

#[tauri::command]
fn rename_account(app: AppHandle, id: String, label: String) -> Result<(), String> {
    let label = label.trim();
    if label.is_empty() {
        return Err("lege naam".into());
    }
    let mut accounts = read_accounts(&app);
    let account = accounts
        .iter_mut()
        .find(|a| a.id == id)
        .ok_or("account niet gevonden")?;
    account.label = label.to_string();
    write_accounts(&app, &accounts)
}

#[tauri::command]
fn remove_account(app: AppHandle, id: String, delete_config_dir: bool) -> Result<(), String> {
    let mut accounts = read_accounts(&app);
    let idx = accounts
        .iter()
        .position(|a| a.id == id)
        .ok_or("account niet gevonden")?;
    let removed = accounts.remove(idx);

    let secrets_file = secrets_path(&app)?;
    let mut secrets = read_secrets_map(&secrets_file);
    secrets.remove(&namespaced_key(&removed.id));

    if removed.active {
        // Promoveer het eerstvolgende account van dezelfde provider; zonder
        // opvolger moet ook de canonieke key weg, anders zou reconcile er
        // meteen weer een "Account 1" van maken.
        if let Some(next) = accounts.iter_mut().find(|a| a.provider == removed.provider) {
            next.active = true;
            let next = next.clone();
            mirror_active_account(&mut secrets, &next);
        } else if let Some(canon) = provider_canonical_env(&removed.provider) {
            secrets.remove(canon);
        }
    }

    write_secrets_map(&secrets_file, &secrets)?;
    write_accounts(&app, &accounts)?;

    if delete_config_dir && removed.kind == "login" {
        if let Ok(dir) = account_config_dir(&app, &removed) {
            let _ = std::fs::remove_dir_all(&dir);
        }
    }
    Ok(())
}

#[tauri::command]
fn set_account_key(app: AppHandle, id: String, value: String) -> Result<(), String> {
    let accounts = read_accounts(&app);
    let account = accounts
        .iter()
        .find(|a| a.id == id)
        .ok_or("account niet gevonden")?;
    let secrets_file = secrets_path(&app)?;
    let mut secrets = read_secrets_map(&secrets_file);
    let value = value.trim();
    if value.is_empty() {
        secrets.remove(&namespaced_key(&account.id));
    } else {
        secrets.insert(namespaced_key(&account.id), value.to_string());
    }
    if account.active {
        mirror_active_account(&mut secrets, account);
    }
    write_secrets_map(&secrets_file, &secrets)
}

#[tauri::command]
fn set_active_account(app: AppHandle, id: String) -> Result<(), String> {
    let mut accounts = read_accounts(&app);
    let target = accounts
        .iter()
        .find(|a| a.id == id)
        .cloned()
        .ok_or("account niet gevonden")?;
    for a in &mut accounts {
        if a.provider == target.provider {
            a.active = a.id == target.id;
        }
    }
    if target.kind == "login" {
        account_config_dir(&app, &target)?;
    }
    let secrets_file = secrets_path(&app)?;
    let mut secrets = read_secrets_map(&secrets_file);
    mirror_active_account(&mut secrets, &target);
    write_secrets_map(&secrets_file, &secrets)?;
    write_accounts(&app, &accounts)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    load_dotenv();
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .manage(PtyState::default())
        .manage(FsRoots::default())
        .manage(CredentialScope::default())
        .setup(|app| {
            let handle = app.handle().clone();
            load_secrets_env(&handle);
            match start_tasks_watcher(&handle) {
                Ok(debouncer) => {
                    // Watcher's internal thread does the work; we just need to
                    // keep the Debouncer alive for the app lifetime. Drop would
                    // stop the watcher, so leak intentionally.
                    std::mem::forget(debouncer);
                }
                Err(e) => eprintln!("vibemind: tasks watcher failed: {e}"),
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            spawn_pty,
            write_pty,
            resize_pty,
            kill_pty,
            load_state,
            save_state,
            list_skills,
            save_skill,
            delete_skill,
            clear_skills,
            load_tasks,
            save_tasks,
            load_presets,
            save_presets,
            transcribe_audio,
            save_pane_buffer,
            clear_pane_buffer,
            clear_all_pane_buffers,
            start_oauth_listener,
            register_fs_roots,
            read_dir,
            read_text_file,
            write_text_file,
            list_secret_keys,
            set_secret,
            set_credential_scope,
            list_accounts,
            add_account,
            rename_account,
            remove_account,
            set_account_key,
            set_active_account,
            runs::load_runs,
            runs::save_runs,
            runs::load_flows,
            runs::save_flows,
            runs::save_run_text,
            runs::load_run_text,
            runs::delete_run_texts,
            runs::clear_runs,
            runs::run_check,
            git::git_available,
            git::git_repo_info,
            git::git_checkpoint,
            git::git_diff_files,
            git::git_diff_stat,
            git::git_diff_text,
            git::git_restore_plan,
            git::git_restore,
            git::git_prune_checkpoints,
            mcp::mcp_status,
            mcp::mcp_register,
            mcp::mcp_unregister,
            mcp::mcp_list_servers,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
