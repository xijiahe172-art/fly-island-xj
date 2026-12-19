//! Fetch a website's own favicon for the quick-links page. Only public http(s) pages are read;
//! the result is a small data URL stored in the page's own local storage.

use serde::Serialize;
use std::time::Duration;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FetchedQuickLinkIcon {
    mime: String,
    data_url: String,
}

const MAX_ICON_BYTES: usize = 512 * 1024;
const MAX_HTML_BYTES: usize = 512 * 1024;
const CLAUDE_APP_ICON: &[u8] = include_bytes!("../assets/quick-links/claude.png");

fn base64(bytes: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity((bytes.len() + 2) / 3 * 4);
    for chunk in bytes.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = chunk.get(1).copied().unwrap_or(0) as u32;
        let b2 = chunk.get(2).copied().unwrap_or(0) as u32;
        let value = (b0 << 16) | (b1 << 8) | b2;
        out.push(TABLE[((value >> 18) & 63) as usize] as char);
        out.push(TABLE[((value >> 12) & 63) as usize] as char);
        out.push(if chunk.len() > 1 { TABLE[((value >> 6) & 63) as usize] as char } else { '=' });
        out.push(if chunk.len() > 2 { TABLE[(value & 63) as usize] as char } else { '=' });
    }
    out
}

fn icon_mime(content_type: Option<&str>, url: &reqwest::Url) -> String {
    if let Some(value) = content_type {
        let mime = value.split(';').next().unwrap_or("").trim().to_lowercase();
        if mime.starts_with("image/") {
            return mime;
        }
    }
    let path = url.path().to_lowercase();
    if path.ends_with(".svg") {
        "image/svg+xml".to_string()
    } else if path.ends_with(".png") {
        "image/png".to_string()
    } else if path.ends_with(".webp") {
        "image/webp".to_string()
    } else if path.ends_with(".jpg") || path.ends_with(".jpeg") {
        "image/jpeg".to_string()
    } else {
        "image/x-icon".to_string()
    }
}

fn looks_like_html(bytes: &[u8]) -> bool {
    let trimmed: Vec<u8> = bytes
        .iter()
        .copied()
        .skip_while(|byte| byte.is_ascii_whitespace())
        .take(32)
        .collect();
    let prefix = String::from_utf8_lossy(&trimmed).to_ascii_lowercase();
    prefix.starts_with("<!doctype html") || prefix.starts_with("<html")
}

async fn fetch_icon(client: &reqwest::Client, url: reqwest::Url) -> Option<FetchedQuickLinkIcon> {
    let response = client
        .get(url.clone())
        .header(reqwest::header::ACCEPT, "image/avif,image/webp,image/png,image/svg+xml,image/*,*/*;q=0.5")
        .send()
        .await
        .ok()?;
    if !response.status().is_success() {
        return None;
    }
    let content_type = response
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|value| value.to_str().ok())
        .map(str::to_string);
    let mime = icon_mime(content_type.as_deref(), &url);
    if !mime.starts_with("image/") {
        return None;
    }
    if response.content_length().is_some_and(|length| length as usize > MAX_ICON_BYTES) {
        return None;
    }
    let bytes = response.bytes().await.ok()?;
    if bytes.is_empty() || bytes.len() > MAX_ICON_BYTES || looks_like_html(&bytes) {
        return None;
    }
    Some(FetchedQuickLinkIcon {
        mime: mime.clone(),
        data_url: format!("data:{mime};base64,{}", base64(&bytes)),
    })
}

fn attr(tag: &str, name: &str) -> Option<String> {
    let lower = tag.to_lowercase();
    let marker = format!("{name}=");
    let start = lower.find(&marker)? + marker.len();
    let rest = tag.get(start..)?.trim_start();
    let quote = rest.chars().next()?;
    if quote == '"' || quote == '\'' {
        let content = &rest[1..];
        let end = content.find(quote)?;
        Some(content[..end].to_string())
    } else {
        let end = rest.find(|c: char| c.is_whitespace() || c == '>').unwrap_or(rest.len());
        Some(rest[..end].to_string())
    }
}

fn icon_link_from_html(html: &str, base: &reqwest::Url) -> Option<reqwest::Url> {
    let lower = html.to_lowercase();
    let mut cursor = 0;
    while let Some(offset) = lower[cursor..].find("<link") {
        let start = cursor + offset;
        let end = lower[start..].find('>').map(|pos| start + pos + 1)?;
        let tag = &html[start..end];
        let rel = attr(tag, "rel").unwrap_or_default().to_lowercase();
        if rel.split_whitespace().any(|part| part == "icon" || part == "apple-touch-icon") {
            if let Some(href) = attr(tag, "href") {
                if let Ok(url) = base.join(href.trim()) {
                    if matches!(url.scheme(), "http" | "https") {
                        return Some(url);
                    }
                }
            }
        }
        cursor = end;
    }
    None
}

#[tauri::command]
pub async fn fetch_quick_link_icon(url: String) -> Result<Option<FetchedQuickLinkIcon>, String> {
    let base = reqwest::Url::parse(url.trim()).map_err(|_| "无效的网址".to_string())?;
    if !matches!(base.scheme(), "http" | "https") || base.host_str().is_none() {
        return Err("只支持 http 或 https 网址".to_string());
    }
    let client = reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(4))
        .timeout(Duration::from_secs(9))
        .redirect(reqwest::redirect::Policy::limited(4))
        .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36")
        .build()
        .map_err(|_| "无法创建网络客户端".to_string())?;

    if matches!(
        base.host_str().unwrap_or("").to_lowercase().as_str(),
        "claude.ai" | "www.claude.ai"
    ) {
        return Ok(Some(FetchedQuickLinkIcon {
            mime: "image/png".to_string(),
            data_url: format!("data:image/png;base64,{}", base64(CLAUDE_APP_ICON)),
        }));
    }

    let origin = format!("{}://{}", base.scheme(), base.authority());
    let root = reqwest::Url::parse(&format!("{origin}/")).map_err(|_| "无效的网址".to_string())?;

    if matches!(base.host_str().unwrap_or("").to_lowercase().as_str(), "github.com" | "www.github.com") {
        if let Ok(icon_url) = reqwest::Url::parse("https://github.com/apple-touch-icon.png") {
            if let Some(icon) = fetch_icon(&client, icon_url).await {
                return Ok(Some(icon));
            }
        }
    }
    if matches!(
        base.host_str().unwrap_or("").to_lowercase().as_str(),
        "chatgpt.com" | "www.chatgpt.com" | "chat.openai.com"
    ) {
        if let Ok(icon_url) = reqwest::Url::parse("https://openai.com/favicon.svg") {
            if let Some(icon) = fetch_icon(&client, icon_url).await {
                return Ok(Some(icon));
            }
        }
    }

    if let Ok(response) = client.get(root.clone()).send().await {
        if response.status().is_success() {
            let too_large = response
                .content_length()
                .is_some_and(|len| len as usize > MAX_HTML_BYTES);
            if !too_large {
                if let Ok(html) = response.text().await {
                    if html.len() <= MAX_HTML_BYTES {
                        if let Some(icon_url) = icon_link_from_html(&html, &root) {
                            if let Some(icon) = fetch_icon(&client, icon_url).await {
                                return Ok(Some(icon));
                            }
                        }
                    }
                }
            }
        }
    }

    for path in ["apple-touch-icon.png", "favicon.ico", "favicon.png"] {
        if let Ok(icon_url) = root.join(path) {
            if let Some(icon) = fetch_icon(&client, icon_url).await {
                return Ok(Some(icon));
            }
        }
    }
    Ok(None)
}
