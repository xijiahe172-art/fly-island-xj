//! Minimal read-only view of Claude Code / Codex local session files for the Agent page:
//! newest sessions, their first user prompt, last reply and the host application they came from.

use serde::Serialize;
use serde_json::Value;
use std::{
    fs::{self, File},
    io::{Read, Seek, SeekFrom},
    path::{Path, PathBuf},
    time::{SystemTime, UNIX_EPOCH},
};

use super::snapshot::{parse_timestamp_ms, system_time_to_unix_millis};

const MAX_FILES: usize = 16;
const HEAD_BYTES: u64 = 160 * 1024;
const TAIL_BYTES: u64 = 256 * 1024;
const TITLE_CHARS: usize = 70;
const REPLY_CHARS: usize = 160;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExternalAgentSession {
    pub provider: String,
    pub id: String,
    pub title: String,
    pub project: String,
    pub reply: Option<String>,
    pub preview: String,
    pub updated_at: i64,
    pub host: String,
    pub pending: bool,
}

fn now_millis() -> i64 {
    system_time_to_unix_millis(SystemTime::now()).unwrap_or(0)
}

fn millis(time: SystemTime) -> i64 {
    system_time_to_unix_millis(time).unwrap_or(0)
}

fn push_files(dir: &Path, depth: usize, out: &mut Vec<(i64, PathBuf)>) {
    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        let Ok(kind) = entry.file_type() else {
            continue;
        };
        if kind.is_dir() && depth > 0 {
            push_files(&path, depth - 1, out);
        } else if kind.is_file()
            && path.extension().is_some_and(|ext| ext == "jsonl")
        {
            if let Ok(modified) = entry.metadata().and_then(|meta| meta.modified()) {
                out.push((millis(modified), path));
            }
        }
    }
}

fn read_ranges(path: &Path) -> (Vec<String>, Vec<String>) {
    let Ok(mut file) = File::open(path) else {
        return (Vec::new(), Vec::new());
    };
    let Ok(size) = file.metadata().map(|meta| meta.len()) else {
        return (Vec::new(), Vec::new());
    };
    let mut head = vec![0_u8; size.min(HEAD_BYTES) as usize];
    let head_len = file.read(&mut head).unwrap_or(0);
    head.truncate(head_len);
    let tail_len = size.min(TAIL_BYTES);
    let mut tail = vec![0_u8; tail_len as usize];
    if file.seek(SeekFrom::Start(size - tail_len)).is_ok() {
        let read = file.read(&mut tail).unwrap_or(0);
        tail.truncate(read);
    } else {
        tail.clear();
    }
    (
        String::from_utf8_lossy(&head).lines().map(str::to_string).collect(),
        String::from_utf8_lossy(&tail).lines().map(str::to_string).collect(),
    )
}

fn content_text(content: &Value) -> String {
    if let Some(text) = content.as_str() {
        return text.to_string();
    }
    let Some(items) = content.as_array() else {
        return String::new();
    };
    let mut parts = Vec::new();
    for item in items {
        if let Some(text) = item
            .get("text")
            .or_else(|| item.get("input_text"))
            .or_else(|| item.get("output_text"))
            .and_then(Value::as_str)
        {
            parts.push(text.to_string());
        }
    }
    parts.join(" ")
}

fn clean_prompt(text: &str) -> String {
    let mut lines = Vec::new();
    for line in text.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty()
            || trimmed.starts_with('<')
            || trimmed.starts_with(">>>")
            || trimmed.starts_with("# AGENTS.md")
            || trimmed.starts_with("AGENTS.md instructions")
            || trimmed.starts_with("The following is the Codex agent history")
            || trimmed.starts_with("Time sampled")
            || trimmed.starts_with("Current runtime context")
        {
            continue;
        }
        lines.push(trimmed);
        if lines.len() >= 2 {
            break;
        }
    }
    let joined = lines.join(" ");
    let cleaned = joined.split_whitespace().collect::<Vec<_>>().join(" ");
    truncate_chars(cleaned.trim(), TITLE_CHARS)
}

fn reply_text(text: &str) -> String {
    let mut parts = Vec::new();
    for line in text.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed.starts_with("```") || trimmed.starts_with("~~~") {
            continue;
        }
        let mut content = trimmed.trim_start_matches(['#', '>', ' ', '*', '+', '-']);
        if content.starts_with('|') {
            content = content.trim_matches('|').trim();
        }
        if content.is_empty() || content.chars().all(|c| c == '-' || c == ':') {
            continue;
        }
        parts.push(content);
    }
    let joined = parts.join(" ").split_whitespace().collect::<Vec<_>>().join(" ");
    truncate_chars(joined.trim(), REPLY_CHARS)
}

fn truncate_chars(value: &str, max: usize) -> String {
    let mut chars = value.chars();
    let prefix: String = chars.by_ref().take(max).collect();
    if chars.next().is_some() {
        format!("{prefix}…")
    } else {
        prefix
    }
}

fn project_name(cwd: &str) -> String {
    Path::new(cwd)
        .file_name()
        .map(|name| name.to_string_lossy().to_string())
        .unwrap_or_default()
}

fn codex_host(meta: &Value) -> String {
    let originator = meta["originator"].as_str().unwrap_or("").trim();
    let source = meta["source"].as_str().unwrap_or("").trim();
    if originator.to_lowercase().contains("desktop") {
        return "Codex Desktop".to_string();
    }
    if source.eq_ignore_ascii_case("vscode") {
        return "VS Code".to_string();
    }
    if originator.to_lowercase().contains("cli") {
        return "Codex CLI".to_string();
    }
    if !originator.is_empty() {
        return originator.to_string();
    }
    if !source.is_empty() {
        return source.to_string();
    }
    "Codex".to_string()
}

fn parse_codex(path: &Path, modified: i64) -> Option<ExternalAgentSession> {
    let (head, tail) = read_ranges(path);
    let mut meta = Value::Null;
    let mut first_user = String::new();
    let mut id = String::new();
    let mut last_reply = String::new();
    let mut preview = String::new();
    let mut updated = modified;
    let mut pending = false;
    let mut saw_task_event = false;

    let scan = |lines: &[String], meta: &mut Value, first_user: &mut String| {
        for line in lines {
            let Ok(value) = serde_json::from_str::<Value>(line) else {
                continue;
            };
            if value["type"] == "session_meta" {
                *meta = value["payload"].clone();
            } else if value["type"] == "response_item"
                && value["payload"]["type"] == "message"
                && value["payload"]["role"] == "user"
                && first_user.is_empty()
            {
                let text = clean_prompt(&content_text(&value["payload"]["content"]));
                if !text.is_empty() {
                    *first_user = text;
                }
            }
        }
    };
    scan(&head, &mut meta, &mut first_user);
    scan(&tail, &mut meta, &mut first_user);

    for line in &tail {
        let Ok(value) = serde_json::from_str::<Value>(line) else {
            continue;
        };
        if let Some(timestamp) = value["timestamp"].as_str().and_then(parse_timestamp_ms) {
            updated = updated.max(timestamp);
        }
        let kind = value["type"].as_str().unwrap_or("");
        let payload = &value["payload"];
        if kind == "response_item" && payload["type"] == "message" {
            let role = payload["role"].as_str().unwrap_or("");
            let text = content_text(&payload["content"]);
            if role == "assistant" && !text.trim().is_empty() {
                let cleaned = reply_text(&text);
                if !cleaned.is_empty() {
                    last_reply = cleaned;
                }
            } else if role == "user" {
                let cleaned = clean_prompt(&text);
                if !cleaned.is_empty() {
                    preview = cleaned;
                    pending = true;
                }
            }
        } else if kind == "event_msg" {
            match payload["type"].as_str().unwrap_or("") {
                "task_started" => {
                    pending = true;
                    saw_task_event = true;
                }
                "task_complete" | "turn_aborted" => {
                    pending = false;
                    saw_task_event = true;
                }
                "user_message" => {
                    if let Some(text) = payload["message"].as_str() {
                        let cleaned = clean_prompt(text);
                        if !cleaned.is_empty() {
                            preview = cleaned;
                            pending = true;
                        }
                    }
                }
                _ => {}
            }
        }
    }
    if !saw_task_event && last_reply.is_empty() && preview.is_empty() {
        return None;
    }

    id = meta["id"]
        .as_str()
        .or_else(|| meta["session_id"].as_str())
        .map(str::to_string)
        .unwrap_or_else(|| {
            path.file_stem()
                .map(|name| name.to_string_lossy().to_string())
                .unwrap_or_default()
        });
    let cwd = meta["cwd"].as_str().unwrap_or("");
    if meta["thread_source"].as_str() == Some("guardian_review")
        || meta["source"].get("subagent").is_some()
    {
        return None;
    }
    let host = codex_host(&meta);
    let title = if !first_user.is_empty() {
        first_user
    } else {
        project_name(cwd)
    };
    let title = if title.is_empty() { "Codex".to_string() } else { title };
    let preview = if preview.is_empty() {
        title.clone()
    } else {
        preview
    };
    Some(ExternalAgentSession {
        provider: "codex".to_string(),
        id,
        title,
        project: project_name(cwd),
        reply: (!last_reply.is_empty()).then_some(last_reply),
        preview,
        updated_at: updated,
        host,
        pending,
    })
}

fn read_codex(home: &Path) -> Vec<ExternalAgentSession> {
    let root = std::env::var_os("CODEX_HOME")
        .map(PathBuf::from)
        .filter(|path| path.is_absolute())
        .unwrap_or_else(|| home.join(".codex"));
    let mut files = Vec::new();
    push_files(&root.join("sessions"), 4, &mut files);
    files.sort_by_key(|(modified, _)| std::cmp::Reverse(*modified));
    files.truncate(MAX_FILES);
    files
        .into_iter()
        .filter_map(|(modified, path)| parse_codex(&path, modified))
        .collect()
}

fn claude_host(meta: &Value) -> String {
    if let Some(client) = meta["clientType"].as_str().or_else(|| meta["client"].as_str()) {
        if client.eq_ignore_ascii_case("vscode") {
            return "VS Code".to_string();
        }
        if !client.is_empty() {
            return client.to_string();
        }
    }
    "Claude Code".to_string()
}

fn parse_claude(path: &Path, modified: i64) -> Option<ExternalAgentSession> {
    let (head, tail) = read_ranges(path);
    let mut id = String::new();
    let mut cwd = String::new();
    let mut first_user = String::new();
    let mut preview = String::new();
    let mut last_reply = String::new();
    let mut updated = modified;
    let mut host = "Claude Code".to_string();
    let mut summary = String::new();
    let mut pending = false;

    for lines in [&head, &tail] {
        for line in lines.iter() {
            let Ok(value) = serde_json::from_str::<Value>(line) else {
                continue;
            };
            if let Some(session_id) = value["sessionId"].as_str() {
                id = session_id.to_string();
            }
            if let Some(value_cwd) = value["cwd"].as_str() {
                cwd = value_cwd.to_string();
            }
            if let Some(title) = value["summary"].as_str() {
                if !title.trim().is_empty() {
                    summary = title.trim().to_string();
                }
            }
            if let Some(timestamp) = value["timestamp"].as_str().and_then(parse_timestamp_ms) {
                updated = updated.max(timestamp);
            }
            let kind = value["type"].as_str().unwrap_or("");
            let message = &value["message"];
            let role = message["role"].as_str().unwrap_or(kind);
            let text = content_text(&message["content"]);
            if (kind == "user" || role == "user") && !text.trim().is_empty() {
                let cleaned = clean_prompt(&text);
                if !cleaned.is_empty() && !text.starts_with("<command-") {
                    if first_user.is_empty() {
                        first_user = cleaned.clone();
                    }
                    preview = cleaned;
                    pending = true;
                }
            } else if (kind == "assistant" || role == "assistant") && !text.trim().is_empty() {
                let cleaned = reply_text(&text);
                if !cleaned.is_empty() {
                    last_reply = cleaned;
                    pending = false;
                    host = claude_host(&value);
                }
            }
        }
    }
    if first_user.is_empty() && last_reply.is_empty() && preview.is_empty() && summary.is_empty() {
        return None;
    }
    if id.is_empty() {
        id = path
            .file_stem()
            .map(|name| name.to_string_lossy().to_string())
            .unwrap_or_default();
    }
    let title = if !summary.is_empty() {
        truncate_chars(&summary, TITLE_CHARS)
    } else if !first_user.is_empty() {
        first_user
    } else {
        project_name(&cwd)
    };
    let title = if title.is_empty() { "Claude Code".to_string() } else { title };
    let preview = if preview.is_empty() { title.clone() } else { preview };
    Some(ExternalAgentSession {
        provider: "claudeCode".to_string(),
        id,
        title,
        project: project_name(&cwd),
        reply: (!last_reply.is_empty()).then_some(last_reply),
        preview,
        updated_at: updated,
        host,
        pending,
    })
}

fn read_claude(home: &Path) -> Vec<ExternalAgentSession> {
    let root = std::env::var_os("CLAUDE_CONFIG_DIR")
        .map(PathBuf::from)
        .filter(|path| path.is_absolute())
        .unwrap_or_else(|| home.join(".claude"));
    let projects = root.join("projects");
    let Ok(entries) = fs::read_dir(&projects) else {
        return Vec::new();
    };
    let mut files = Vec::new();
    for project in entries.flatten() {
        if project.file_type().is_ok_and(|kind| kind.is_dir()) {
            if let Ok(items) = fs::read_dir(project.path()) {
                for item in items.flatten() {
                    let path = item.path();
                    if path.extension().is_some_and(|ext| ext == "jsonl") {
                        if let Ok(modified) = item.metadata().and_then(|meta| meta.modified()) {
                            files.push((millis(modified), path));
                        }
                    }
                }
            }
        }
    }
    files.sort_by_key(|(modified, _)| std::cmp::Reverse(*modified));
    files.truncate(MAX_FILES);
    files
        .into_iter()
        .filter_map(|(modified, path)| parse_claude(&path, modified))
        .collect()
}

#[tauri::command]
pub fn read_external_agent_sessions(limit: usize) -> Vec<ExternalAgentSession> {
    let _ = now_millis();
    let Some(home) = std::env::var_os("USERPROFILE").map(PathBuf::from) else {
        return Vec::new();
    };
    let mut sessions = read_codex(&home);
    sessions.extend(read_claude(&home));
    sessions.sort_by_key(|session| std::cmp::Reverse(session.updated_at));
    sessions.truncate(limit.clamp(1, 30));
    sessions
}
