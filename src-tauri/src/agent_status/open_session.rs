//! Bring an agent session's own app forward. Codex Desktop uses its registered thread link;
//! DSH has no known per-session URL here, so its window is focused by the session title.

use windows::{
    core::BOOL,
    Win32::{
        Foundation::{HWND, LPARAM},
    UI::WindowsAndMessaging::{EnumWindows, GetWindowTextLengthW, GetWindowTextW, IsWindowVisible},
    },
};

fn safe_session_id(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 100
        && id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
}

fn open_codex_link(id: &str, host: &str) -> Result<(), String> {
    if !safe_session_id(id) {
        return Err("会话 ID 无效，无法打开对应对话。".to_string());
    }
    let host_lower = host.to_lowercase();
    if host_lower.contains("desktop") {
        return tauri_plugin_opener::open_url(format!("codex://threads/{id}"), None::<&str>)
            .map_err(|error| format!("无法打开 Codex Desktop 会话：{error}"));
    }
    if host_lower == "vs code" {
        return tauri_plugin_opener::open_url(format!("code://openai.chatgpt/local/{id}"), None::<&str>)
            .map_err(|error| format!("无法打开 VS Code 里的 Codex 会话：{error}"));
    }
    Err("这个会话运行在终端或其他应用里，请到原来的 Codex 窗口继续对话。".to_string())
}

fn open_claude_link(id: &str, host: &str) -> Result<(), String> {
    if !safe_session_id(id) {
        return Err("会话 ID 无效，无法打开对应对话。".to_string());
    }
    if host.to_lowercase() == "vs code" {
        return tauri_plugin_opener::open_url(
            format!("code://anthropic.claude-code/open?session={id}"),
            None::<&str>,
        )
        .map_err(|error| format!("无法打开 VS Code 里的 Claude Code 会话：{error}"));
    }
    Err("这个会话没有可用的 Claude 桌面链接，请到原来的 Claude Code 窗口继续对话。".to_string())
}

struct WindowSearch<'a> {
    title: &'a str,
    fallback_dsh: Option<HWND>,
    best_match: Option<HWND>,
}

unsafe extern "system" fn find_window(window: HWND, context: LPARAM) -> BOOL {
    let search = &mut *(context.0 as *mut WindowSearch<'_>);
    if !IsWindowVisible(window).as_bool() {
        return true.into();
    }
    let length = GetWindowTextLengthW(window);
    if length <= 0 {
        return true.into();
    }
    let mut buffer = vec![0u16; length as usize + 1];
    let copied = GetWindowTextW(window, &mut buffer) as usize;
    if copied == 0 {
        return true.into();
    }
    let title = String::from_utf16_lossy(&buffer[..copied]);
    let lower = title.to_lowercase();
    let needle = search.title.trim().to_lowercase();
    if needle.chars().count() >= 2 && lower.contains(&needle) {
        search.best_match = Some(window);
        return true.into();
    }
    if search.fallback_dsh.is_none()
        && (lower.contains("deepseek harness") || lower.contains("dsh desktop"))
    {
        search.fallback_dsh = Some(window);
    }
    true.into()
}

fn focus_dsh_window(title: &str) -> Result<(), String> {
    let mut search = WindowSearch {
        title,
        fallback_dsh: None,
        best_match: None,
    };
    unsafe {
        EnumWindows(
            Some(find_window),
            LPARAM((&mut search as *mut WindowSearch<'_>) as isize),
        )
        .map_err(|error| format!("无法查找 DeepSeek Harness 窗口：{error}"))?;
    }
    let window = search
        .best_match
        .or(search.fallback_dsh)
        .ok_or_else(|| "没有找到 DeepSeek Harness 窗口，请先从桌面打开它。".to_string())?;
    crate::messenger_activation::activate_existing_window(window, "DeepSeek Harness")
}

#[tauri::command]
pub fn open_agent_session(
    provider: String,
    id: String,
    host: String,
    title: Option<String>,
) -> Result<(), String> {
    match provider.as_str() {
        "codex" => open_codex_link(&id, &host),
        "claudeCode" => open_claude_link(&id, &host),
        "dsh" => focus_dsh_window(title.as_deref().unwrap_or("")),
        _ => Err("暂不支持打开这种 Agent 会话。".to_string()),
    }
}
