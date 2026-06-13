// Koppeling van de meegeleverde vibemind-mcp server aan Claude Code, via de
// `claude` CLI (Instellingen → MCP-servers). We schrijven bewust nooit zelf in
// ~/.claude.json: dat bestand bevat ook OAuth-state en projecthistoriek; de
// CLI is het stabiele koppelvlak.
//
// Belangrijk: de commands draaien met dezelfde CLAUDE_CONFIG_DIR als spawn_pty
// (actief login-account → per-account config-dir). Anders landt een
// user-scope-registratie in het verkeerde config-bestand en zien de panes de
// server nooit.

use std::path::{Path, PathBuf};
use std::process::Command;

use serde::Serialize;
use tauri::AppHandle;

const SERVER_NAME: &str = "vibemind";

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct McpStatus {
    claude_found: bool,
    claude_path: Option<String>,
    binary_path: String,
    binary_exists: bool,
    registered: bool,
    registered_command: Option<String>,
    stale: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct McpServer {
    name: String,
    command: String,
    healthy: Option<bool>,
}

fn exe_name() -> &'static str {
    if cfg!(windows) {
        "vibemind-mcp.exe"
    } else {
        "vibemind-mcp"
    }
}

// De sidecar staat naast de hoofd-exe: in productie bundelt Tauri hem daar
// (externalBin), en in dev kopieert tauri-build hem — zonder target-triple in
// de naam — naar target/debug. Fallback voor een raw `cargo run`: het andere
// profiel in dezelfde target-dir.
fn mcp_binary_path() -> PathBuf {
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            let sibling = dir.join(exe_name());
            if sibling.exists() {
                return sibling;
            }
            if let Some(target) = dir.parent() {
                for profile in ["release", "debug"] {
                    let candidate = target.join(profile).join(exe_name());
                    if candidate.exists() {
                        return candidate;
                    }
                }
            }
            return sibling;
        }
    }
    PathBuf::from(exe_name())
}

// Zelfde env als spawn_pty voor het actieve Anthropic-login-account, zodat de
// registratie in het config-dir belandt dat de Claude-panes ook gebruiken.
fn claude_env(app: &AppHandle) -> Vec<(String, String)> {
    let mut envs = Vec::new();
    for account in crate::read_accounts(app) {
        if account.active && account.kind == "login" && account.provider == "anthropic" {
            if let (Some(var), Ok(dir)) = (
                crate::provider_config_dir_env(&account.provider),
                crate::account_config_dir(app, &account),
            ) {
                envs.push((var.to_string(), dir.to_string_lossy().to_string()));
            }
        }
    }
    envs
}

#[cfg(windows)]
fn hide_console(cmd: &mut Command) {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    cmd.creation_flags(CREATE_NO_WINDOW);
}

#[cfg(not(windows))]
fn hide_console(_cmd: &mut Command) {}

// `claude` is op Windows meestal een npm-.cmd-shim; CreateProcess kan die niet
// direct starten, dus via `cmd /C`. Args gaan altijd als argv-array mee —
// nooit als shell-string — zodat spaties in paden veilig zijn.
fn claude_command(claude: &Path, args: &[&str]) -> Command {
    let ext = claude
        .extension()
        .map(|e| e.to_string_lossy().to_lowercase());
    let mut cmd = if cfg!(windows) && matches!(ext.as_deref(), Some("cmd") | Some("bat")) {
        let mut c = Command::new("cmd");
        c.arg("/C").arg(claude);
        c
    } else {
        Command::new(claude)
    };
    cmd.args(args);
    hide_console(&mut cmd);
    cmd
}

fn run_claude(
    app: &AppHandle,
    claude: &Path,
    args: &[&str],
) -> Result<(bool, String, String), String> {
    let mut cmd = claude_command(claude, args);
    for (k, v) in claude_env(app) {
        cmd.env(k, v);
    }
    let out = cmd
        .output()
        .map_err(|e| format!("claude starten mislukt: {e}"))?;
    Ok((
        out.status.success(),
        String::from_utf8_lossy(&out.stdout).into_owned(),
        String::from_utf8_lossy(&out.stderr).into_owned(),
    ))
}

#[cfg(windows)]
fn find_claude_cli() -> Option<PathBuf> {
    let mut cmd = Command::new("cmd");
    cmd.args(["/C", "where claude"]);
    hide_console(&mut cmd);
    if let Ok(out) = cmd.output() {
        if out.status.success() {
            if let Some(line) = String::from_utf8_lossy(&out.stdout)
                .lines()
                .map(str::trim)
                .find(|l| !l.is_empty())
            {
                let p = PathBuf::from(line);
                if p.exists() {
                    return Some(p);
                }
            }
        }
    }
    let mut candidates = Vec::new();
    if let Ok(home) = std::env::var("USERPROFILE") {
        candidates.push(PathBuf::from(home).join(".local").join("bin").join("claude.exe"));
    }
    if let Ok(appdata) = std::env::var("APPDATA") {
        candidates.push(PathBuf::from(appdata).join("npm").join("claude.cmd"));
    }
    candidates.into_iter().find(|p| p.exists())
}

#[cfg(not(windows))]
fn find_claude_cli() -> Option<PathBuf> {
    // Login-shell zodat het PATH van de gebruiker geldt: het PATH van een
    // GUI-app op macOS is minimaal (/usr/bin:/bin:…).
    let shell = crate::user_shell();
    let mut cmd = Command::new(&shell);
    cmd.args(["-l", "-c", "command -v claude"]);
    if let Ok(out) = cmd.output() {
        if out.status.success() {
            if let Some(line) = String::from_utf8_lossy(&out.stdout)
                .lines()
                .map(str::trim)
                .find(|l| !l.is_empty())
            {
                let p = PathBuf::from(line);
                if p.exists() {
                    return Some(p);
                }
            }
        }
    }
    let home = std::env::var("HOME").unwrap_or_default();
    [
        format!("{home}/.claude/local/claude"),
        format!("{home}/.local/bin/claude"),
        "/opt/homebrew/bin/claude".to_string(),
        "/usr/local/bin/claude".to_string(),
    ]
    .into_iter()
    .map(PathBuf::from)
    .find(|p| p.exists())
}

fn same_path(a: &str, b: &Path) -> bool {
    let b = b.to_string_lossy();
    if cfg!(windows) {
        a.trim_matches('"').eq_ignore_ascii_case(b.trim_matches('"'))
    } else {
        a.trim_matches('"') == b.trim_matches('"')
    }
}

fn status_impl(app: &AppHandle) -> Result<McpStatus, String> {
    let binary = mcp_binary_path();
    let claude = find_claude_cli();
    let mut status = McpStatus {
        claude_found: claude.is_some(),
        claude_path: claude
            .as_ref()
            .map(|p| p.to_string_lossy().into_owned()),
        binary_path: binary.to_string_lossy().into_owned(),
        binary_exists: binary.exists(),
        registered: false,
        registered_command: None,
        stale: false,
    };
    let Some(claude) = claude else {
        return Ok(status);
    };
    // Niet-geregistreerd geeft een non-zero exit — dat is geen fout.
    let (ok, stdout, _) = run_claude(app, &claude, &["mcp", "get", SERVER_NAME])?;
    if !ok {
        return Ok(status);
    }
    status.registered = true;
    for line in stdout.lines() {
        if let Some(rest) = line.trim().strip_prefix("Command:") {
            let cmd = rest.trim().to_string();
            status.stale = !same_path(&cmd, &binary);
            status.registered_command = Some(cmd);
            break;
        }
    }
    Ok(status)
}

#[tauri::command]
pub async fn mcp_status(app: AppHandle) -> Result<McpStatus, String> {
    tauri::async_runtime::spawn_blocking(move || status_impl(&app))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn mcp_register(app: AppHandle) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let binary = mcp_binary_path();
        if !binary.exists() {
            return Err(format!(
                "vibemind-mcp niet gevonden op {}",
                binary.to_string_lossy()
            ));
        }
        let claude =
            find_claude_cli().ok_or("Claude Code CLI (claude) niet gevonden")?;
        // Bestaande (mogelijk verouderde of local-scope) registratie opruimen;
        // fouten hier zijn onschuldig — er was dan gewoon niets te verwijderen.
        let _ = run_claude(&app, &claude, &["mcp", "remove", "--scope", "user", SERVER_NAME]);
        let _ = run_claude(&app, &claude, &["mcp", "remove", SERVER_NAME]);
        let bin = binary.to_string_lossy().into_owned();
        let (ok, _, stderr) = run_claude(
            &app,
            &claude,
            &["mcp", "add", "--scope", "user", SERVER_NAME, "--", &bin],
        )?;
        if !ok {
            return Err(if stderr.trim().is_empty() {
                "claude mcp add is mislukt".to_string()
            } else {
                stderr.trim().to_string()
            });
        }
        Ok(())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn mcp_unregister(app: AppHandle) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let claude =
            find_claude_cli().ok_or("Claude Code CLI (claude) niet gevonden")?;
        let (ok, _, _) = run_claude(
            &app,
            &claude,
            &["mcp", "remove", "--scope", "user", SERVER_NAME],
        )?;
        if ok {
            return Ok(());
        }
        // Legacy: via de README handmatig zonder scope (local) geregistreerd.
        let (ok, _, stderr) = run_claude(&app, &claude, &["mcp", "remove", SERVER_NAME])?;
        if !ok {
            return Err(if stderr.trim().is_empty() {
                "claude mcp remove is mislukt".to_string()
            } else {
                stderr.trim().to_string()
            });
        }
        Ok(())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn mcp_list_servers(app: AppHandle) -> Result<Vec<McpServer>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let claude =
            find_claude_cli().ok_or("Claude Code CLI (claude) niet gevonden")?;
        // `claude mcp list` health-checkt elke server en kan seconden duren —
        // de UI roept dit daarom alleen lazy aan.
        let (ok, stdout, stderr) = run_claude(&app, &claude, &["mcp", "list"])?;
        if !ok {
            return Err(if stderr.trim().is_empty() {
                "claude mcp list is mislukt".to_string()
            } else {
                stderr.trim().to_string()
            });
        }
        // Regels zoals "naam: commando - ✓ Connected" / "… - ✗ Failed".
        let mut servers = Vec::new();
        for line in stdout.lines() {
            let t = line.trim();
            if t.is_empty() || t.starts_with("Checking") {
                continue;
            }
            let Some((name, rest)) = t.split_once(':') else {
                continue;
            };
            let rest = rest.trim();
            let healthy = if rest.contains('✓') {
                Some(true)
            } else if rest.contains('✗') {
                Some(false)
            } else {
                None
            };
            let command = rest.split(" - ").next().unwrap_or(rest).trim().to_string();
            servers.push(McpServer {
                name: name.trim().to_string(),
                command,
                healthy,
            });
        }
        Ok(servers)
    })
    .await
    .map_err(|e| e.to_string())?
}
