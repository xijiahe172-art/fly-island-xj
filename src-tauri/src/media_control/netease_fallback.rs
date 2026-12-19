//! NetEase title fallback for systems where the player does not publish a media session.
//! The window title is only used for display; playback commands fall back to the system media keys.

use windows::{
    core::BOOL,
    Win32::{
        Foundation::{HWND, LPARAM},
        UI::WindowsAndMessaging::{EnumWindows, GetWindowTextLengthW, GetWindowTextW, IsWindowVisible},
    },
};

use super::service::{MediaSessionInfo, MediaState};

pub(super) const SESSION_ID: &str = "netease-window-fallback";
const SESSION_LABEL: &str = "网易云音乐";

struct TitleSearch {
    found: Option<String>,
}

unsafe extern "system" fn find_title_window(window: HWND, context: LPARAM) -> BOOL {
    let search = &mut *(context.0 as *mut TitleSearch);
    if !IsWindowVisible(window).as_bool() {
        return true.into();
    }
    let process_id = crate::win32::process::window_process_id(window);
    let Some(path) = crate::win32::process::image_path(process_id) else {
        return true.into();
    };
    if !path.to_ascii_lowercase().ends_with("cloudmusic.exe") {
        return true.into();
    }
    let length = GetWindowTextLengthW(window);
    if length <= 0 {
        return true.into();
    }
    let mut buffer = vec![0u16; length as usize + 1];
    let copied = GetWindowTextW(window, &mut buffer) as usize;
    if copied > 0 {
        let title = String::from_utf16_lossy(&buffer[..copied]);
        if !title.trim().is_empty() && search.found.as_ref().is_none_or(|old| title.len() > old.len()) {
            search.found = Some(title);
        }
    }
    true.into()
}

fn window_title() -> Option<String> {
    let mut search = TitleSearch { found: None };
    unsafe {
        let _ = EnumWindows(
            Some(find_title_window),
            LPARAM((&mut search as *mut TitleSearch) as isize),
        );
    }
    search.found
}

fn parse_title(raw: &str) -> Option<(String, Option<String>)> {
    let mut title = raw.trim();
    for suffix in [" - 网易云音乐", " - NetEase Cloud Music", " - 网易云音乐 PC版"] {
        if let Some(stripped) = title.strip_suffix(suffix) {
            title = stripped.trim();
            break;
        }
    }
    if title.is_empty() || title == "网易云音乐" || title == "NetEase Cloud Music" {
        return None;
    }
    if let Some((song, artist)) = title.rsplit_once(" - ") {
        let song = song.trim();
        let artist = artist.trim();
        if !song.is_empty() {
            return Some((
                song.to_string(),
                (!artist.is_empty()).then(|| artist.to_string()),
            ));
        }
    }
    Some((title.to_string(), None))
}

pub(super) fn read_state(audio_active: bool, audio_peak: f32, volume: f32) -> Option<MediaState> {
    let (title, artist) = parse_title(&window_title()?)?;
    let playing = audio_active;
    Some(MediaState {
        available: true,
        audio_active,
        audio_peak,
        playback_status: if playing { "playing" } else { "paused" },
        title: Some(title),
        artist,
        album: None,
        thumbnail: None,
        position_ms: 0,
        duration_ms: 0,
        can_seek: false,
        can_next: true,
        can_previous: true,
        shuffle_active: None,
        can_shuffle: false,
        repeat_mode: "unknown",
        can_repeat: false,
        volume,
        source_app: Some("cloudmusic.exe".to_string()),
        active_session_id: Some(SESSION_ID.to_string()),
        sessions: vec![MediaSessionInfo {
            id: SESSION_ID.to_string(),
            label: SESSION_LABEL.to_string(),
            playing,
        }],
        updated_at: super::session::current_unix_millis(),
    })
}
