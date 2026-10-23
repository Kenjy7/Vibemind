// Runs, flows en verificatie-commando's.
//
// Runs zijn het journaal van elke geïnjecteerde prompt. Metadata gaat in
// `runs.json` (zelfde atomic-write + fs2-lock-patroon als tasks.json); de zware
// tekst — de prompt en de output-snapshot — staat per run apart op schijf in
// `runs/<id>.prompt.txt` en `runs/<id>.txt`, zoals panes/<paneId>.txt dat al
// doet. Zo blijft runs.json klein genoeg om bij elke mutatie in z'n geheel te
// herschrijven.
//
// `run_check` draait een verificatie-commando (pnpm build, tsc --noEmit) BUITEN
// een PTY. Dat moet, want de PTY-laag levert geen exit code: `pty:<id>:exit`
// heeft een lege payload. Een gewone std::process::Command geeft wel een status.

use std::io::Read;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

use serde::Serialize;
use tauri::{AppHandle, Manager, State};

use crate::{resolve_within_roots, user_shell, FsRoots};

// ---- Paden ---------------------------------------------------------------

fn config_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_config_dir()
        .map_err(|e| format!("app_config_dir: {e}"))?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

fn runs_file(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(config_dir(app)?.join("runs.json"))
}

fn flows_file(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(config_dir(app)?.join("flows.json"))
}

fn runs_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = config_dir(app)?.join("runs");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

/// Run-id's komen uit nanoid, maar ze passeren ook de MCP-laag, dus behandel ze
/// als onbetrouwbaar: alleen [A-Za-z0-9_-], gecapt, en nooit leeg. Zonder dit
/// kan een id met `..` of een separator buiten runs/ schrijven.
fn sanitize_id(id: &str) -> Result<String, String> {
    let cleaned: String = id
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
        .take(64)
        .collect();
    if cleaned.is_empty() {
        return Err("ongeldig run-id".to_string());
    }
    Ok(cleaned)
}

/// Exclusieve lock naast het doelbestand, vastgehouden tot de File gedropt
/// wordt. Zelfde truc als acquire_tasks_lock, maar per bestand zodat runs en
/// flows elkaar niet blokkeren.
fn acquire_lock(path: &Path) -> Result<std::fs::File, String> {
    use fs2::FileExt;
    let lock_path = path.with_extension("json.lock");
    let file = std::fs::OpenOptions::new()
        .write(true)
        .create(true)
        .truncate(true)
        .open(&lock_path)
        .map_err(|e| format!("open lock: {e}"))?;
    file.lock_exclusive().map_err(|e| format!("flock: {e}"))?;
    Ok(file)
}

fn load_json_array(path: &Path) -> Result<serde_json::Value, String> {
    if !path.exists() {
        return Ok(serde_json::json!([]));
    }
    let raw = std::fs::read_to_string(path).map_err(|e| e.to_string())?;
    if raw.trim().is_empty() {
        return Ok(serde_json::json!([]));
    }
    serde_json::from_str(&raw).map_err(|e| e.to_string())
}

fn save_json_atomic(path: &Path, value: &serde_json::Value) -> Result<(), String> {
    let _lock = acquire_lock(path)?;
    let raw = serde_json::to_string_pretty(value).map_err(|e| e.to_string())?;
    let tmp = path.with_extension("json.tmp");
    std::fs::write(&tmp, raw).map_err(|e| e.to_string())?;
    std::fs::rename(&tmp, path).map_err(|e| e.to_string())?;
    Ok(())
}

// ---- Runs ----------------------------------------------------------------

#[tauri::command]
pub fn load_runs(app: AppHandle) -> Result<serde_json::Value, String> {
    load_json_array(&runs_file(&app)?)
}

#[tauri::command]
pub fn save_runs(app: AppHandle, runs: serde_json::Value) -> Result<(), String> {
    save_json_atomic(&runs_file(&app)?, &runs)
}

#[tauri::command]
pub fn load_flows(app: AppHandle) -> Result<serde_json::Value, String> {
    load_json_array(&flows_file(&app)?)
}

#[tauri::command]
pub fn save_flows(app: AppHandle, flows: serde_json::Value) -> Result<(), String> {
    save_json_atomic(&flows_file(&app)?, &flows)
}

/// Sla de volledige prompt (`kind` = "prompt") of de output-snapshot
/// (`kind` = "output") van een run op.
#[tauri::command]
pub fn save_run_text(
    app: AppHandle,
    run_id: String,
    kind: String,
    content: String,
) -> Result<(), String> {
    let name = run_text_filename(&run_id, &kind)?;
    let path = runs_dir(&app)?.join(name);
    let tmp = path.with_extension("tmp");
    std::fs::write(&tmp, content).map_err(|e| e.to_string())?;
    std::fs::rename(&tmp, &path).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn load_run_text(app: AppHandle, run_id: String, kind: String) -> Result<String, String> {
    let name = run_text_filename(&run_id, &kind)?;
    let path = runs_dir(&app)?.join(name);
    if !path.exists() {
        return Ok(String::new());
    }
    std::fs::read_to_string(&path).map_err(|e| e.to_string())
}

fn run_text_filename(run_id: &str, kind: &str) -> Result<String, String> {
    let id = sanitize_id(run_id)?;
    match kind {
        "prompt" => Ok(format!("{id}.prompt.txt")),
        "output" => Ok(format!("{id}.txt")),
        other => Err(format!("onbekend run-tekstsoort: {other}")),
    }
}

/// Verwijder de tekstbestanden van runs die door de retentie zijn opgeruimd.
/// De frontend geeft de id's die weg mogen; onbekende id's worden stil
/// overgeslagen zodat een half-opgeruimde staat geen fout oplevert.
#[tauri::command]
pub fn delete_run_texts(app: AppHandle, run_ids: Vec<String>) -> Result<u32, String> {
    let dir = runs_dir(&app)?;
    let mut removed = 0u32;
    for raw in run_ids {
        let Ok(id) = sanitize_id(&raw) else { continue };
        for name in [format!("{id}.txt"), format!("{id}.prompt.txt")] {
            if std::fs::remove_file(dir.join(name)).is_ok() {
                removed += 1;
            }
        }
    }
    Ok(removed)
}

/// Wis álle run-data. Gebruikt door purgeLocalUserData bij een accountwissel:
/// runs horen bij één gebruiker en mogen niet overlopen naar de volgende.
#[tauri::command]
pub fn clear_runs(app: AppHandle) -> Result<(), String> {
    let path = runs_file(&app)?;
    if path.exists() {
        save_json_atomic(&path, &serde_json::json!([]))?;
    }
    let dir = runs_dir(&app)?;
    if let Ok(entries) = std::fs::read_dir(&dir) {
        for entry in entries.flatten() {
            let _ = std::fs::remove_file(entry.path());
        }
    }
    Ok(())
}

// ---- Verificatie-commando's ---------------------------------------------

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CheckResult {
    pub code: Option<i32>,
    pub stdout: String,
    pub stderr: String,
    pub duration_ms: u64,
    pub timed_out: bool,
}

// Houd de output klein genoeg om in runs.json-buurt te passen én om de UI niet
// te verstikken. We bewaren de STAART: bij een gefaalde build staat de fout
// onderaan.
const MAX_STREAM_BYTES: usize = 64 * 1024;
const POLL_MS: u64 = 50;

fn tail(s: &str, max: usize) -> String {
    if s.len() <= max {
        return s.to_string();
    }
    // Knip op een char-grens zodat we geen UTF-8 splijten.
    let start = s.len() - max;
    let idx = (start..s.len())
        .find(|i| s.is_char_boundary(*i))
        .unwrap_or(s.len());
    format!("…\n{}", &s[idx..])
}

/// Draai één verificatie-commando in `cwd` en geef de exit code terug.
///
/// `cwd` gaat door dezelfde FsRoots-allowlist als de bestandsverkenner, dus dit
/// kan alleen binnen een gekoppelde workspace-map draaien. Het commando zelf is
/// bewust vrij: de gebruiker configureert het in projectinstellingen en kan in
/// een pane toch al alles typen.
#[tauri::command(async)]
pub fn run_check(
    cwd: String,
    command: String,
    timeout_ms: u64,
    state: State<FsRoots>,
) -> Result<CheckResult, String> {
    let dir = resolve_within_roots(&cwd, &state)?;
    if command.trim().is_empty() {
        return Err("leeg commando".to_string());
    }

    let mut cmd = shell_command(command.trim());
    cmd.current_dir(&dir);
    cmd.stdout(std::process::Stdio::piped());
    cmd.stderr(std::process::Stdio::piped());
    cmd.stdin(std::process::Stdio::null());

    let started = Instant::now();
    let mut child = cmd.spawn().map_err(|e| format!("spawn: {e}"))?;

    // De pipes moeten op eigen threads gelezen worden: een volle pipe-buffer
    // laat het kind anders hangen terwijl wij op de exit wachten (klassieke
    // deadlock bij een luidruchtige build).
    let mut out_pipe = child.stdout.take();
    let mut err_pipe = child.stderr.take();
    let out_handle = std::thread::spawn(move || read_stream(&mut out_pipe));
    let err_handle = std::thread::spawn(move || read_stream(&mut err_pipe));

    // std::process::Child kan niet met timeout wachten, dus pollen we try_wait.
    let deadline = Duration::from_millis(timeout_ms.max(1_000));
    let mut timed_out = false;
    let status = loop {
        match child.try_wait().map_err(|e| e.to_string())? {
            Some(status) => break Some(status),
            None => {
                if started.elapsed() >= deadline {
                    // Hele procesboom: anders houden pnpm/node (kinderen van de
                    // shell) de stdout-pipe open en blijft de join hieronder hangen.
                    kill_tree(&mut child);
                    let _ = child.wait();
                    timed_out = true;
                    break None;
                }
                std::thread::sleep(Duration::from_millis(POLL_MS));
            }
        }
    };

    let stdout = out_handle.join().unwrap_or_default();
    let stderr = err_handle.join().unwrap_or_default();

    Ok(CheckResult {
        code: status.and_then(|s| s.code()),
        stdout: tail(&stdout, MAX_STREAM_BYTES),
        stderr: tail(&stderr, MAX_STREAM_BYTES),
        duration_ms: started.elapsed().as_millis() as u64,
        timed_out,
    })
}

fn read_stream<R: Read>(pipe: &mut Option<R>) -> String {
    let Some(reader) = pipe.as_mut() else {
        return String::new();
    };
    let mut buf = Vec::new();
    let _ = reader.read_to_end(&mut buf);
    String::from_utf8_lossy(&buf).into_owned()
}

/// Stop het kind én alles wat het startte. `Child::kill` raakt alleen de shell.
fn kill_tree(child: &mut std::process::Child) {
    let pid = child.id();
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        let _ = std::process::Command::new("taskkill")
            .args(["/T", "/F", "/PID", &pid.to_string()])
            .creation_flags(CREATE_NO_WINDOW)
            .status();
    }
    #[cfg(not(windows))]
    {
        // Negatieve pid = de procesgroep die shell_command aanmaakte.
        let _ = std::process::Command::new("kill")
            .args(["-KILL", "--", &format!("-{pid}")])
            .status();
    }
    let _ = child.kill();
}

/// Wrap een commandostring in de shell van de gebruiker. Anders dan
/// `build_shell_command` (die een pane interactief openhoudt) willen we hier een
/// proces dat uitvoert en dan afsluit, zodat er een exit code komt.
fn shell_command(trimmed: &str) -> std::process::Command {
    #[cfg(not(windows))]
    {
        let mut cmd = std::process::Command::new(user_shell());
        // -l zodat PATH van de gebruiker (nvm, pnpm, homebrew) geladen is; een
        // GUI-app erft die anders niet. Geen -i: niet-interactief.
        cmd.arg("-l").arg("-c").arg(trimmed);
        // Eigen procesgroep, zodat kill_tree bij een timeout de hele boom raakt.
        use std::os::unix::process::CommandExt;
        cmd.process_group(0);
        cmd
    }
    #[cfg(windows)]
    {
        let shell = user_shell();
        let lower = shell.to_lowercase();
        let is_powershell = lower.contains("powershell") || lower.contains("pwsh");
        let mut cmd = std::process::Command::new(&shell);
        if is_powershell {
            cmd.arg("-NoLogo")
                .arg("-NonInteractive")
                .arg("-ExecutionPolicy")
                .arg("Bypass")
                .arg("-Command")
                .arg(trimmed);
        } else {
            cmd.arg("/C").arg(trimmed);
        }
        // Geen console-venster laten opflitsen bij elke check.
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            const CREATE_NO_WINDOW: u32 = 0x0800_0000;
            cmd.creation_flags(CREATE_NO_WINDOW);
        }
        cmd
    }
}
