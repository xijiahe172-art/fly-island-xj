//! File shelf: paths dropped on the island, kept as references so they can be dragged out,
//! copied, opened or revealed later. Removing an entry never touches the original file.

use arboard::Clipboard;
use serde::{Deserialize, Serialize};
use std::{
    fs,
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicU64, Ordering},
        mpsc, Mutex, MutexGuard, OnceLock, PoisonError,
    },
};
use tauri::{AppHandle, Emitter, Manager, WebviewWindow};
use tauri_plugin_opener::OpenerExt;

const CHANGED_EVENT: &str = "file-shelf-changed";
const FILE_NAME: &str = "file-shelf.json";
const MAX_ITEMS: usize = 100;
static ITEMS: OnceLock<Mutex<Vec<FileShelfItem>>> = OnceLock::new();
static STORAGE_PATH: OnceLock<PathBuf> = OnceLock::new();
static NEXT_ID: AtomicU64 = AtomicU64::new(0);

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileShelfItem {
    id: String,
    path: String,
    name: String,
    #[serde(default)]
    is_dir: bool,
    #[serde(default)]
    size: u64,
    #[serde(default)]
    added_at: i64,
    #[serde(default)]
    pinned: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileShelfEntry {
    #[serde(flatten)]
    item: FileShelfItem,
    missing: bool,
    unreachable: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileShelfSnapshot {
    items: Vec<FileShelfEntry>,
}

fn lock_items() -> MutexGuard<'static, Vec<FileShelfItem>> {
    ITEMS
        .get_or_init(|| Mutex::new(Vec::new()))
        .lock()
        .unwrap_or_else(PoisonError::into_inner)
}

fn storage_path() -> Option<&'static PathBuf> {
    STORAGE_PATH.get()
}

fn save_locked(items: &[FileShelfItem]) -> Result<(), String> {
    let Some(path) = storage_path() else {
        return Ok(());
    };
    let content = serde_json::to_string_pretty(items)
        .map_err(|error| format!("Failed to serialize the file shelf: {error}"))?;
    fs::write(path, content).map_err(|error| format!("Failed to save the file shelf: {error}"))
}

fn snapshot_locked(items: &[FileShelfItem]) -> FileShelfSnapshot {
    FileShelfSnapshot {
        items: items
            .iter()
            .map(|item| FileShelfEntry {
                missing: !Path::new(&item.path).exists(),
                unreachable: false,
                item: item.clone(),
            })
            .collect(),
    }
}

fn snapshot() -> Result<FileShelfSnapshot, String> {
    let items = lock_items();
    Ok(snapshot_locked(&items))
}

fn emit_changed(app: &AppHandle) {
    let _ = app.emit(CHANGED_EVENT, ());
}

fn item_for_path(path: String, now: i64) -> Option<FileShelfItem> {
    let source = Path::new(&path);
    let metadata = fs::metadata(source).ok()?;
    let name = source
        .file_name()
        .map(|value| value.to_string_lossy().to_string())
        .filter(|value| !value.is_empty())
        .unwrap_or_else(|| path.clone());
    let id_suffix = NEXT_ID.fetch_add(1, Ordering::Relaxed);
    Some(FileShelfItem {
        id: format!("{now}-{id_suffix}"),
        path,
        name,
        is_dir: metadata.is_dir(),
        size: if metadata.is_dir() { 0 } else { metadata.len() },
        added_at: now,
        pinned: false,
    })
}

pub(crate) fn init(app: &AppHandle) -> Result<(), String> {
    if STORAGE_PATH.get().is_some() {
        return Ok(());
    }
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|error| format!("Failed to resolve app data directory: {error}"))?;
    fs::create_dir_all(&dir).map_err(|error| error.to_string())?;
    let path = dir.join(FILE_NAME);
    let _ = STORAGE_PATH.set(path.clone());
    let loaded = fs::read_to_string(&path)
        .ok()
        .and_then(|content| serde_json::from_str::<Vec<FileShelfItem>>(&content).ok())
        .unwrap_or_default();
    let mut items = lock_items();
    if items.is_empty() {
        *items = loaded;
    }
    Ok(())
}

#[tauri::command]
pub fn get_file_shelf() -> Result<FileShelfSnapshot, String> {
    snapshot()
}

fn numbered_file_name(name: &str, number: usize, is_dir: bool, items: &[FileShelfItem]) -> String {
    let path = Path::new(name);
    let stem = path.file_stem().and_then(|value| value.to_str()).unwrap_or(name);
    let extension = path.extension().and_then(|value| value.to_str()).filter(|value| !value.is_empty());
    let mut number = number;
    loop {
        let candidate = if is_dir {
            format!("{name}—#{number}")
        } else if let Some(extension) = extension {
            format!("{stem}—#{number}.{extension}")
        } else {
            format!("{stem}—#{number}")
        };
        if !items.iter().any(|item| item.name.to_lowercase() == candidate.to_lowercase()) {
            return candidate;
        }
        number += 1;
    }
}

#[tauri::command]
pub fn add_file_shelf_paths(app: AppHandle, paths: Vec<String>) -> Result<FileShelfSnapshot, String> {
    let now = current_millis();
    let mut items = lock_items();
    for path in paths {
        let key = path.to_lowercase();
        let duplicate_count = items.iter().filter(|item| item.path.to_lowercase() == key).count();
        if let Some(mut item) = item_for_path(path, now) {
            if duplicate_count > 0 {
                item.name = numbered_file_name(&item.name, duplicate_count + 1, item.is_dir, &items);
            }
            items.insert(0, item);
        }
    }
    while items.len() > MAX_ITEMS {
        let Some(index) = items.iter().rposition(|item| !item.pinned) else {
            break;
        };
        items.remove(index);
    }
    let next = items.clone();
    save_locked(&next)?;
    let result = snapshot_locked(&next);
    drop(items);
    emit_changed(&app);
    Ok(result)
}

#[tauri::command]
pub fn remove_file_shelf_items(app: AppHandle, ids: Vec<String>) -> Result<FileShelfSnapshot, String> {
    let mut items = lock_items();
    items.retain(|item| !ids.contains(&item.id));
    let next = items.clone();
    save_locked(&next)?;
    let result = snapshot_locked(&next);
    drop(items);
    emit_changed(&app);
    Ok(result)
}

#[tauri::command]
pub fn toggle_file_shelf_pin(app: AppHandle, id: String) -> Result<FileShelfSnapshot, String> {
    let mut items = lock_items();
    if let Some(index) = items.iter().position(|item| item.id == id) {
        let next_pinned = !items[index].pinned;
        items[index].pinned = next_pinned;
        if next_pinned && index > 0 {
            let item = items.remove(index);
            items.insert(0, item);
        }
    }
    let next = items.clone();
    save_locked(&next)?;
    let result = snapshot_locked(&next);
    drop(items);
    emit_changed(&app);
    Ok(result)
}

#[tauri::command]
pub fn clear_file_shelf(app: AppHandle) -> Result<FileShelfSnapshot, String> {
    let mut items = lock_items();
    items.clear();
    save_locked(&items)?;
    let result = snapshot_locked(&items);
    drop(items);
    emit_changed(&app);
    Ok(result)
}

fn existing_paths(ids: &[String]) -> Result<Vec<String>, String> {
    let items = lock_items();
    let paths: Vec<String> = items
        .iter()
        .filter(|item| ids.contains(&item.id))
        .map(|item| item.path.clone())
        .filter(|path| Path::new(path).exists())
        .collect();
    if paths.is_empty() {
        return Err("These files no longer exist.".to_string());
    }
    Ok(paths)
}

#[tauri::command]
pub async fn copy_file_shelf_items(ids: Vec<String>) -> Result<(), String> {
    let paths = existing_paths(&ids)?;
    let paths: Vec<PathBuf> = paths.into_iter().map(PathBuf::from).collect();
    tauri::async_runtime::spawn_blocking(move || {
        Clipboard::new()
            .map_err(|error| format!("Failed to open the clipboard: {error}"))?
            .set()
            .file_list(&paths)
            .map_err(|error| format!("Failed to copy the files: {error}"))
    })
    .await
    .map_err(|error| format!("Copy task failed: {error}"))?
}

#[tauri::command]
pub async fn open_file_shelf_item(app: AppHandle, id: String) -> Result<(), String> {
    let path = lock_items()
        .iter()
        .find(|item| item.id == id)
        .map(|item| item.path.clone())
        .ok_or_else(|| "This item is no longer on the shelf.".to_string())?;
    app.opener()
        .open_path(path, None::<&str>)
        .map_err(|error| format!("Failed to open the file: {error}"))
}

#[tauri::command]
pub async fn reveal_file_shelf_item(app: AppHandle, id: String) -> Result<(), String> {
    let path = lock_items()
        .iter()
        .find(|item| item.id == id)
        .map(|item| item.path.clone())
        .ok_or_else(|| "This item is no longer on the shelf.".to_string())?;
    app.opener()
        .reveal_item_in_dir(path)
        .map_err(|error| format!("Failed to show the file in its folder: {error}"))
}

#[tauri::command]
pub async fn start_file_shelf_drag(
    window: WebviewWindow,
    ids: Vec<String>,
    remove_after: bool,
) -> Result<FileShelfSnapshot, String> {
    let paths = existing_paths(&ids)?;
    let (sender, receiver) = mpsc::channel();
    let drag_window = window.clone();
    window
        .run_on_main_thread(move || {
            let result = drag_window
                .hwnd()
                .map_err(|error| error.to_string())
                .and_then(|hwnd| crate::win32::ole::drag_files(hwnd, &paths));
            let _ = sender.send(result);
        })
        .map_err(|error| format!("Failed to start the drag: {error}"))?;
    let outcome = tauri::async_runtime::spawn_blocking(move || receiver.recv())
        .await
        .map_err(|error| format!("Failed to finish the drag: {error}"))?
        .map_err(|_| "The drag ended unexpectedly.".to_string())??;
    let dropped = outcome != crate::win32::ole::DragOutcome::None;
    if remove_after && dropped {
        let mut items = lock_items();
        items.retain(|item| !ids.contains(&item.id));
        save_locked(&items)?;
        drop(items);
        let _ = window.emit(CHANGED_EVENT, ());
    }
    snapshot()
}

fn current_millis() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|duration| duration.as_millis() as i64)
        .unwrap_or(0)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn item(name: &str) -> FileShelfItem {
        FileShelfItem {
            id: name.to_string(),
            path: name.to_string(),
            name: name.to_string(),
            is_dir: false,
            size: 0,
            added_at: 0,
            pinned: false,
        }
    }

    #[test]
    fn duplicate_name_adds_number_before_extension() {
        let items = vec![item("1号文件.md")];
        assert_eq!(numbered_file_name("1号文件.md", 2, false, &items), "1号文件—#2.md");
    }

    #[test]
    fn parenthesized_name_keeps_its_own_format() {
        let items = vec![item("1号文件（2）.md")];
        assert_eq!(numbered_file_name("1号文件（2）.md", 2, false, &items), "1号文件（2）—#2.md");
    }

    #[test]
    fn numbered_name_skips_an_existing_collision() {
        let items = vec![item("1号文件.md"), item("1号文件—#2.md")];
        assert_eq!(numbered_file_name("1号文件.md", 2, false, &items), "1号文件—#3.md");
    }

    #[test]
    fn directories_and_names_without_extension_are_supported() {
        let items = vec![item("资料"), item("README")];
        assert_eq!(numbered_file_name("资料", 2, true, &items), "资料—#2");
        assert_eq!(numbered_file_name("README", 2, false, &items), "README—#2");
    }
}
