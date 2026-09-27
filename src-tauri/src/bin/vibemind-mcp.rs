// Vibemind MCP server — exposes the running Vibemind app's tasks / workspaces
// / panes to Claude Code (and any other MCP client) over stdio JSON-RPC.
//
// This binary is intentionally dependency-light: it reads the same files the
// GUI writes (tasks.json, vibemind.json) on each call so it always sees the
// latest state without needing an IPC channel.
//
// All MCP messages are newline-delimited JSON. Protocol version: 2024-11-05.

use std::io::{self, BufRead, Write};
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use fs2::FileExt;
use serde_json::{json, Value};

const BUNDLE_ID: &str = "be.jukecoding.vibemind";
const PROTOCOL_VERSION: &str = "2024-11-05";

fn data_dir() -> PathBuf {
    dirs::config_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join(BUNDLE_ID)
}

fn read_json(path: &PathBuf) -> Value {
    match std::fs::read_to_string(path) {
        Ok(raw) => serde_json::from_str(&raw).unwrap_or(Value::Null),
        Err(_) => Value::Null,
    }
}

fn read_tasks() -> Vec<Value> {
    let v = read_json(&data_dir().join("tasks.json"));
    v.as_array().cloned().unwrap_or_default()
}

fn read_state() -> Value {
    read_json(&data_dir().join("vibemind.json"))
}

fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

fn gen_id() -> String {
    // 8-char hex from a random source (matches the GUI's nanoid(8) shape).
    let mut bytes = [0u8; 4];
    let _ = std::fs::File::open("/dev/urandom")
        .and_then(|mut f| std::io::Read::read_exact(&mut f, &mut bytes));
    let nanos = now_ms() as u32;
    let mix: u32 = u32::from_le_bytes(bytes) ^ nanos;
    format!("{mix:08x}")
}

// Acquire exclusive lock on tasks.json.lock; returns a guard that releases
// on drop. Read-modify-write the tasks array under this lock.
fn with_tasks_lock<F, T>(dir: &Path, f: F) -> Result<T, String>
where
    F: FnOnce(&mut Vec<Value>) -> Result<T, String>,
{
    std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    let lock_path = dir.join("tasks.json.lock");
    let lock = std::fs::OpenOptions::new()
        .write(true)
        .create(true)
        .truncate(true)
        .open(&lock_path)
        .map_err(|e| format!("open lock: {e}"))?;
    lock.lock_exclusive().map_err(|e| format!("flock: {e}"))?;

    let tasks_path = dir.join("tasks.json");
    let mut tasks: Vec<Value> = match std::fs::read_to_string(&tasks_path) {
        Ok(raw) => serde_json::from_str(&raw).unwrap_or_default(),
        Err(_) => Vec::new(),
    };
    let result = f(&mut tasks)?;

    let raw = serde_json::to_string_pretty(&tasks).map_err(|e| e.to_string())?;
    let tmp = tasks_path.with_extension("json.tmp");
    std::fs::write(&tmp, raw).map_err(|e| e.to_string())?;
    std::fs::rename(&tmp, &tasks_path).map_err(|e| e.to_string())?;
    Ok(result)
}

// ---- Tool handlers ----

fn tool_list_tasks(args: &Value) -> Value {
    let workspace_filter = args
        .get("workspaceId")
        .and_then(|v| v.as_str())
        .map(|s| s.to_string());
    let tasks = read_tasks();
    let filtered: Vec<Value> = tasks
        .into_iter()
        .filter(|t| {
            workspace_filter
                .as_deref()
                .map(|w| t.get("workspaceId").and_then(|v| v.as_str()) == Some(w))
                .unwrap_or(true)
        })
        .collect();
    json!(filtered)
}

fn tool_list_workspaces(_args: &Value) -> Value {
    let state = read_state();
    state
        .get("workspaces")
        .cloned()
        .unwrap_or_else(|| Value::Array(vec![]))
}

fn tool_update_task_status(args: &Value) -> Result<Value, String> {
    let id = args
        .get("id")
        .and_then(|v| v.as_str())
        .ok_or_else(|| "missing 'id'".to_string())?
        .to_string();
    let status = args
        .get("status")
        .and_then(|v| v.as_str())
        .ok_or_else(|| "missing 'status'".to_string())?
        .to_string();
    if !["todo", "doing", "review", "done"].contains(&status.as_str()) {
        return Err(format!(
            "invalid status '{status}' (use todo|doing|review|done)"
        ));
    }

    with_tasks_lock(&data_dir(), |tasks| {
        let idx = tasks
            .iter()
            .position(|t| t.get("id").and_then(|v| v.as_str()) == Some(id.as_str()))
            .ok_or_else(|| format!("task {id} not found"))?;
        let obj = tasks[idx]
            .as_object_mut()
            .ok_or_else(|| "task is not an object".to_string())?;
        obj.insert("status".to_string(), Value::String(status.clone()));
        obj.insert("updatedAt".to_string(), json!(now_ms()));
        // Clear the pane assignment when moving to done — the pane is free.
        if status == "done" {
            obj.insert("assignedPaneId".to_string(), Value::Null);
        }
        Ok(json!({ "id": id, "status": status }))
    })
}

fn sanitize_pane_id(id: &str) -> String {
    id.chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
        .take(64)
        .collect()
}

fn read_runs() -> Vec<Value> {
    let v = read_json(&data_dir().join("runs.json"));
    v.as_array().cloned().unwrap_or_default()
}

/// Het runjournaal. Hiermee kan de agent in pane 1 opvragen wat de run in pane 2
/// opleverde — inclusief of de build daarna nog groen was.
///
/// Bewust ALLEEN-LEZEN, net als de andere run-tools hieronder: een write-tool die
/// een flow kan starten zou een model prompts laten versturen in andere sessies.
fn tool_list_runs(args: &Value) -> Value {
    let workspace_id = args.get("workspaceId").and_then(|v| v.as_str());
    let limit = args
        .get("limit")
        .and_then(|v| v.as_u64())
        .unwrap_or(20)
        .clamp(1, 200) as usize;

    let mut runs: Vec<Value> = read_runs()
        .into_iter()
        .filter(|r| match workspace_id {
            Some(id) => r.get("workspaceId").and_then(|v| v.as_str()) == Some(id),
            None => true,
        })
        .map(|r| {
            // Alleen de velden die een agent kan gebruiken; de prompt en de volle
            // output blijven achter read_run_output.
            json!({
                "id": r.get("id"),
                "workspaceId": r.get("workspaceId"),
                "paneId": r.get("paneId"),
                "label": r.get("label"),
                "source": r.get("source"),
                "status": r.get("status"),
                "startedAt": r.get("startedAt"),
                "endedAt": r.get("endedAt"),
                "diff": r.get("diff"),
                "verify": r.get("verify"),
                "hasOutput": r.get("hasOutput"),
                "checkpoint": r.get("checkpoint"),
            })
        })
        .collect();
    runs.truncate(limit);
    Value::Array(runs)
}

/// De vastgelegde uitvoer of prompt van één run.
fn tool_read_run_output(args: &Value) -> Result<Value, String> {
    let run_id = args
        .get("runId")
        .and_then(|v| v.as_str())
        .ok_or_else(|| "missing 'runId'".to_string())?;
    let kind = args.get("kind").and_then(|v| v.as_str()).unwrap_or("output");
    let safe = sanitize_pane_id(run_id);
    if safe.is_empty() {
        return Err("invalid runId".to_string());
    }
    let name = match kind {
        "output" => format!("{safe}.txt"),
        "prompt" => format!("{safe}.prompt.txt"),
        other => return Err(format!("unknown kind: {other}")),
    };
    let path = data_dir().join("runs").join(name);
    match std::fs::read_to_string(&path) {
        Ok(content) => Ok(json!({
            "runId": run_id,
            "kind": kind,
            "available": true,
            "content": content,
        })),
        Err(_) => Ok(json!({
            "runId": run_id,
            "kind": kind,
            "available": false,
            "note": "Nothing recorded for this run yet (it may still be running).",
        })),
    }
}

/// De flows (stap-pipelines) die deze install kent.
fn tool_list_flows(_args: &Value) -> Value {
    let v = read_json(&data_dir().join("flows.json"));
    let flows = v.as_array().cloned().unwrap_or_default();
    Value::Array(
        flows
            .into_iter()
            .map(|f| {
                json!({
                    "id": f.get("id"),
                    "name": f.get("name"),
                    "description": f.get("description"),
                    "badge": f.get("badge"),
                    "steps": f.get("steps"),
                })
            })
            .collect(),
    )
}

fn tool_read_pane_output(args: &Value) -> Result<Value, String> {
    let pane_id = args
        .get("paneId")
        .and_then(|v| v.as_str())
        .ok_or_else(|| "missing 'paneId'".to_string())?;
    let max_lines = args.get("maxLines").and_then(|v| v.as_u64());

    let safe = sanitize_pane_id(pane_id);
    if safe.is_empty() {
        return Err("invalid paneId".to_string());
    }
    let path = data_dir().join("panes").join(format!("{safe}.txt"));
    let content = match std::fs::read_to_string(&path) {
        Ok(s) => s,
        Err(_) => {
            return Ok(json!({
                "paneId": pane_id,
                "available": false,
                "note": "No buffer dump yet for this pane (GUI dumps every ~5s once the pane is live)."
            }));
        }
    };

    let trimmed = match max_lines {
        Some(n) if n > 0 => {
            let lines: Vec<&str> = content.lines().collect();
            let start = lines.len().saturating_sub(n as usize);
            lines[start..].join("\n")
        }
        _ => content,
    };

    Ok(json!({
        "paneId": pane_id,
        "available": true,
        "output": trimmed,
    }))
}

fn parse_skill_md(path: &Path) -> Option<Value> {
    let raw = std::fs::read_to_string(path).ok()?;
    let id = path.file_stem()?.to_str()?.to_string();

    let mut name = id.clone();
    let mut description = String::new();
    let mut category = "Custom".to_string();
    let mut badge: Option<String> = None;
    let body;

    if let Some(after_open) = raw.strip_prefix("---\n") {
        if let Some(end_idx) = after_open.find("\n---") {
            let header = &after_open[..end_idx];
            let rest = &after_open[end_idx + "\n---".len()..];
            let rest = rest.strip_prefix('\n').unwrap_or(rest);
            body = rest.trim_start_matches('\n').to_string();
            for line in header.lines() {
                if let Some((k, v)) = line.split_once(':') {
                    let key = k.trim();
                    let value = v.trim().trim_matches('"').to_string();
                    match key {
                        "name" => name = value,
                        "description" => description = value,
                        "category" => category = value,
                        "badge" if !value.is_empty() => badge = Some(value),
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

    let mut obj = serde_json::Map::new();
    obj.insert("id".into(), Value::String(id));
    obj.insert("name".into(), Value::String(name));
    obj.insert("description".into(), Value::String(description));
    obj.insert("category".into(), Value::String(category));
    obj.insert("body".into(), Value::String(body));
    if let Some(b) = badge {
        obj.insert("badge".into(), Value::String(b));
    }
    Some(Value::Object(obj))
}

fn tool_list_skills(_args: &Value) -> Result<Value, String> {
    let dir = data_dir().join("skills");
    let entries = match std::fs::read_dir(&dir) {
        Ok(e) => e,
        Err(_) => return Ok(json!([])),
    };
    let mut skills = Vec::new();
    for entry in entries.flatten() {
        let path = entry.path();
        if path.extension().and_then(|s| s.to_str()) != Some("md") {
            continue;
        }
        if let Some(s) = parse_skill_md(&path) {
            skills.push(s);
        }
    }
    Ok(json!(skills))
}

fn tool_assign_task_to_pane(args: &Value) -> Result<Value, String> {
    let task_id = args
        .get("taskId")
        .and_then(|v| v.as_str())
        .ok_or_else(|| "missing 'taskId'".to_string())?
        .to_string();
    let pane_id = args
        .get("paneId")
        .and_then(|v| v.as_str())
        .ok_or_else(|| "missing 'paneId'".to_string())?
        .to_string();

    let state = read_state();
    let panes = state.get("panes").and_then(|v| v.as_array());
    let pane_exists = panes
        .map(|arr| {
            arr.iter()
                .any(|p| p.get("id").and_then(|v| v.as_str()) == Some(pane_id.as_str()))
        })
        .unwrap_or(false);
    if !pane_exists {
        return Err(format!("pane {pane_id} not found"));
    }

    with_tasks_lock(&data_dir(), |tasks| {
        let idx = tasks
            .iter()
            .position(|t| t.get("id").and_then(|v| v.as_str()) == Some(task_id.as_str()))
            .ok_or_else(|| format!("task {task_id} not found"))?;
        let obj = tasks[idx]
            .as_object_mut()
            .ok_or_else(|| "task is not an object".to_string())?;
        obj.insert("assignedPaneId".to_string(), Value::String(pane_id.clone()));
        obj.insert("status".to_string(), Value::String("doing".to_string()));
        obj.insert("updatedAt".to_string(), json!(now_ms()));
        Ok(json!({
            "taskId": task_id,
            "paneId": pane_id,
            "status": "doing"
        }))
    })
}

fn tool_create_task(args: &Value) -> Result<Value, String> {
    let workspace_id = args
        .get("workspaceId")
        .and_then(|v| v.as_str())
        .ok_or_else(|| "missing 'workspaceId'".to_string())?
        .to_string();
    let title = args
        .get("title")
        .and_then(|v| v.as_str())
        .ok_or_else(|| "missing 'title'".to_string())?
        .to_string();
    let body = args
        .get("body")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();

    with_tasks_lock(&data_dir(), |tasks| {
        let task = json!({
            "id": gen_id(),
            "workspaceId": workspace_id,
            "title": title,
            "body": body,
            "status": "todo",
            "assignedPaneId": null,
            "createdAt": now_ms(),
            "updatedAt": now_ms(),
        });
        tasks.push(task.clone());
        Ok(task)
    })
}

fn tool_list_panes(_args: &Value) -> Value {
    let state = read_state();
    let panes = state
        .get("panes")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    let tasks = read_tasks();

    let enriched: Vec<Value> = panes
        .into_iter()
        .map(|pane| {
            let pane_id = pane.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let current_task = tasks.iter().find(|t| {
                t.get("assignedPaneId").and_then(|v| v.as_str()) == Some(pane_id)
                    && t.get("status").and_then(|v| v.as_str()) == Some("doing")
            });
            let mut obj = pane.as_object().cloned().unwrap_or_default();
            if let Some(task) = current_task {
                obj.insert("currentTask".to_string(), task.clone());
            }
            Value::Object(obj)
        })
        .collect();
    json!(enriched)
}

// ---- MCP wire format helpers ----

fn text_result(text: String) -> Value {
    json!({
        "content": [{ "type": "text", "text": text }],
    })
}

fn json_result(value: Value) -> Value {
    let pretty = serde_json::to_string_pretty(&value).unwrap_or_else(|_| value.to_string());
    text_result(pretty)
}

fn tools_definition() -> Value {
    json!([
        {
            "name": "list_tasks",
            "description": "List Vibemind tasks. Optional workspaceId filters to one workspace.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "workspaceId": {
                        "type": "string",
                        "description": "Workspace id to filter by. Omit for all workspaces."
                    }
                }
            }
        },
        {
            "name": "list_workspaces",
            "description": "List Vibemind workspaces (project folders with their cwd, name, color).",
            "inputSchema": { "type": "object", "properties": {} }
        },
        {
            "name": "list_panes",
            "description": "List currently-running Vibemind panes. Each pane is enriched with the task it's actively working on (if any).",
            "inputSchema": { "type": "object", "properties": {} }
        },
        {
            "name": "update_task_status",
            "description": "Move a Vibemind task to a new status. Setting status to 'done' clears its pane assignment.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "id": { "type": "string", "description": "Task id" },
                    "status": {
                        "type": "string",
                        "enum": ["todo", "doing", "review", "done"],
                        "description": "New status. 'review' = work finished by an agent, waiting on a human or another pane to verify before marking done."
                    }
                },
                "required": ["id", "status"]
            }
        },
        {
            "name": "create_task",
            "description": "Create a new Vibemind task in a workspace. Returns the created task.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "workspaceId": { "type": "string", "description": "Workspace id the task belongs to" },
                    "title": { "type": "string", "description": "Short task title" },
                    "body": { "type": "string", "description": "Optional task body — the prompt that will be injected when assigned to a pane" }
                },
                "required": ["workspaceId", "title"]
            }
        },
        {
            "name": "assign_task_to_pane",
            "description": "Assign a task to a running pane. The Vibemind GUI will then auto-inject the task body into that pane and move the task to 'doing'.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "taskId": { "type": "string", "description": "Task id" },
                    "paneId": { "type": "string", "description": "Target pane id (must currently exist)" }
                },
                "required": ["taskId", "paneId"]
            }
        },
        {
            "name": "read_pane_output",
            "description": "Read the rendered text output of a pane (last buffer snapshot, refreshed every ~5s by the GUI). Optional maxLines tails the last N lines.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "paneId": { "type": "string", "description": "Pane id" },
                    "maxLines": {
                        "type": "integer",
                        "description": "Return only the last N lines",
                        "minimum": 1
                    }
                },
                "required": ["paneId"]
            }
        },
        {
            "name": "list_skills",
            "description": "List all Vibemind skills (prompt templates) with their id, name, description, category and body.",
            "inputSchema": { "type": "object", "properties": {} }
        },
        {
            "name": "list_runs",
            "description": "List the run journal: every prompt that was injected into a pane, with its verify result (did the build stay green?), diff stats and git checkpoint. Newest first. Use this to find out what another pane already did.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "workspaceId": { "type": "string", "description": "Only runs in this workspace." },
                    "limit": { "type": "number", "description": "How many runs to return (default 20, max 200)." }
                }
            }
        },
        {
            "name": "read_run_output",
            "description": "Read the recorded output of a run (what the agent produced), or its prompt. Use after list_runs to see what another session concluded.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "runId": { "type": "string" },
                    "kind": { "type": "string", "enum": ["output", "prompt"], "description": "Default 'output'." }
                },
                "required": ["runId"]
            }
        },
        {
            "name": "list_flows",
            "description": "List the step pipelines (flows) this Vibemind install knows, with their steps. Read-only: starting a flow is deliberately not exposed, because it would let a model submit prompts in other sessions.",
            "inputSchema": { "type": "object", "properties": {} }
        }
    ])
}

// ---- JSON-RPC dispatcher ----

fn handle_call(name: &str, args: &Value) -> Result<Value, String> {
    match name {
        "list_tasks" => Ok(json_result(tool_list_tasks(args))),
        "list_workspaces" => Ok(json_result(tool_list_workspaces(args))),
        "list_panes" => Ok(json_result(tool_list_panes(args))),
        "update_task_status" => Ok(json_result(tool_update_task_status(args)?)),
        "create_task" => Ok(json_result(tool_create_task(args)?)),
        "assign_task_to_pane" => Ok(json_result(tool_assign_task_to_pane(args)?)),
        "read_pane_output" => Ok(json_result(tool_read_pane_output(args)?)),
        "list_skills" => Ok(json_result(tool_list_skills(args)?)),
        "list_runs" => Ok(json_result(tool_list_runs(args))),
        "read_run_output" => Ok(json_result(tool_read_run_output(args)?)),
        "list_flows" => Ok(json_result(tool_list_flows(args))),
        _ => Err(format!("unknown tool: {name}")),
    }
}

fn handle_request(req: &Value) -> Option<Value> {
    let id = req.get("id").cloned();
    let method = req.get("method").and_then(|v| v.as_str()).unwrap_or("");
    let params = req.get("params").cloned().unwrap_or(Value::Null);

    // Notifications (no id) require no response.
    let is_notification = id.is_none();

    let result: Result<Value, (i64, String)> = match method {
        "initialize" => Ok(json!({
            "protocolVersion": PROTOCOL_VERSION,
            "capabilities": { "tools": {} },
            "serverInfo": { "name": "vibemind-mcp", "version": env!("CARGO_PKG_VERSION") }
        })),
        "tools/list" => Ok(json!({ "tools": tools_definition() })),
        "tools/call" => {
            let name = params
                .get("name")
                .and_then(|v| v.as_str())
                .unwrap_or_default();
            let args = params.get("arguments").cloned().unwrap_or(Value::Null);
            match handle_call(name, &args) {
                Ok(v) => Ok(v),
                Err(msg) => Ok(json!({
                    "content": [{ "type": "text", "text": format!("error: {msg}") }],
                    "isError": true
                })),
            }
        }
        "ping" => Ok(json!({})),
        "notifications/initialized" => return None,
        _ => Err((-32601, format!("Method not found: {method}"))),
    };

    if is_notification {
        return None;
    }

    Some(match result {
        Ok(value) => json!({ "jsonrpc": "2.0", "id": id, "result": value }),
        Err((code, message)) => json!({
            "jsonrpc": "2.0",
            "id": id,
            "error": { "code": code, "message": message }
        }),
    })
}

fn main() {
    let stdin = io::stdin();
    let stdout = io::stdout();
    let mut out = stdout.lock();

    for line in stdin.lock().lines() {
        let line = match line {
            Ok(l) => l,
            Err(_) => break,
        };
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        let req: Value = match serde_json::from_str(trimmed) {
            Ok(v) => v,
            Err(e) => {
                let resp = json!({
                    "jsonrpc": "2.0",
                    "id": Value::Null,
                    "error": { "code": -32700, "message": format!("parse error: {e}") }
                });
                let _ = writeln!(out, "{resp}");
                let _ = out.flush();
                continue;
            }
        };
        if let Some(response) = handle_request(&req) {
            let _ = writeln!(out, "{response}");
            let _ = out.flush();
        }
    }
}
