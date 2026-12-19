//! Telegram notifications read from Windows' notification center (no extra process).

use serde::Serialize;
use std::{
    sync::{mpsc, Mutex, OnceLock},
    thread,
    time::Duration,
};
use tauri::{AppHandle, Emitter, Manager, State};
use windows::{
    UI::Notifications::{
        KnownNotificationBindings,
        Management::{UserNotificationListener, UserNotificationListenerAccessStatus},
        NotificationKinds, UserNotification,
    },
    Win32::System::WinRT::{RoInitialize, RoUninitialize, RO_INIT_MULTITHREADED},
};

const EVENT_NAME: &str = "telegram-notifications-changed";
const POLL_INTERVAL: Duration = Duration::from_millis(1200);
const MAX_ITEMS: usize = 50;

static SERVICE: OnceLock<Service> = OnceLock::new();

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TelegramNotice {
    id: String,
    title: String,
    body: String,
    created_at: i64,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum TelegramStatus {
    #[default]
    Disabled,
    Waiting,
    Listening,
    PermissionDenied,
    PermissionRequired,
    Error,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TelegramSnapshot {
    revision: u64,
    enabled: bool,
    status: TelegramStatus,
    items: Vec<TelegramNotice>,
    error: Option<String>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct TelegramEvent {
    snapshot: TelegramSnapshot,
    newest_id: Option<String>,
}

pub struct Service {
    state: Mutex<TelegramSnapshot>,
    wake: mpsc::SyncSender<()>,
}

pub fn init(app: &AppHandle) -> Result<(), String> {
    let (wake, receiver) = mpsc::sync_channel(1);
    let service = Service {
        state: Mutex::new(TelegramSnapshot::default()),
        wake,
    };
    SERVICE
        .set(service)
        .map_err(|_| "Telegram 通知服务已启动。".to_string())?;
    let app = app.clone();
    thread::Builder::new()
        .name("telegram-notifications".into())
        .spawn(move || monitor(app, receiver))
        .map_err(|error| format!("无法启动 Telegram 通知监听：{error}"))?;
    Ok(())
}

fn service() -> Result<&'static Service, String> {
    SERVICE
        .get()
        .ok_or_else(|| "Telegram 通知服务尚未就绪。".to_string())
}

fn publish(app: &AppHandle, snapshot: TelegramSnapshot, newest_id: Option<String>) {
    let _ = app.emit(
        EVENT_NAME,
        TelegramEvent {
            snapshot,
            newest_id,
        },
    );
}

#[tauri::command]
pub fn get_telegram_notification_state() -> Result<TelegramSnapshot, String> {
    Ok(service()?
        .state
        .lock()
        .map_err(|_| "Telegram 通知状态不可用。".to_string())?
        .clone())
}

#[tauri::command]
pub fn set_telegram_notifications_enabled(
    app: AppHandle,
    enabled: bool,
) -> Result<TelegramSnapshot, String> {
    let service = service()?;
    let snapshot = {
        let mut state = service
            .state
            .lock()
            .map_err(|_| "Telegram 通知状态不可用。".to_string())?;
        if state.enabled == enabled {
            return Ok(state.clone());
        }
        state.revision += 1;
        state.enabled = enabled;
        state.status = if enabled {
            TelegramStatus::Waiting
        } else {
            TelegramStatus::Disabled
        };
        state.items.clear();
        state.error = None;
        state.clone()
    };
    publish(&app, snapshot.clone(), None);
    let _ = service.wake.try_send(());
    Ok(snapshot)
}

#[tauri::command]
pub fn clear_telegram_notifications(app: AppHandle) -> Result<TelegramSnapshot, String> {
    let service = service()?;
    let snapshot = {
        let mut state = service
            .state
            .lock()
            .map_err(|_| "Telegram 通知状态不可用。".to_string())?;
        state.items.clear();
        state.revision += 1;
        state.clone()
    };
    publish(&app, snapshot.clone(), None);
    Ok(snapshot)
}

#[tauri::command]
pub fn open_telegram() -> Result<(), String> {
    std::process::Command::new("cmd")
        .args(["/C", "start", "", "tg://"])
        .spawn()
        .map(|_| ())
        .map_err(|error| format!("无法打开 Telegram：{error}"))
}

fn monitor(app: AppHandle, receiver: mpsc::Receiver<()>) {
    let mut previous_ids = std::collections::HashSet::new();
    loop {
        let enabled = service()
            .ok()
            .and_then(|service| service.state.lock().ok().map(|state| state.enabled))
            .unwrap_or(false);
        if !enabled {
            previous_ids.clear();
            if receiver.recv().is_err() {
                return;
            }
            continue;
        }

        let result = read_notifications();
        let changed = {
            let Ok(service) = service() else { return };
            let Ok(mut state) = service.state.lock() else { return };
            let before = state.clone();
            match result {
                Ok((status, mut items)) => {
                    state.status = status;
                    state.error = None;
                    items.sort_by_key(|item| std::cmp::Reverse(item.created_at));
                    items.truncate(MAX_ITEMS);
                    state.items = items;
                }
                Err(error) => {
                    state.status = TelegramStatus::Error;
                    state.error = Some(error);
                    state.items.clear();
                }
            }
            let newest_id = state
                .items
                .iter()
                .find(|item| !previous_ids.contains(&item.id))
                .map(|item| item.id.clone());
            previous_ids = state.items.iter().map(|item| item.id.clone()).collect();
            if state.clone() != before {
                state.revision += 1;
                Some((state.clone(), newest_id))
            } else {
                None
            }
        };
        if let Some((snapshot, newest_id)) = changed {
            publish(&app, snapshot, newest_id);
        }
        if receiver.recv_timeout(POLL_INTERVAL).is_err_and(|error| {
            error == mpsc::RecvTimeoutError::Disconnected
        }) {
            return;
        }
    }
}

struct WinRT;

impl Drop for WinRT {
    fn drop(&mut self) {
        unsafe { RoUninitialize() };
    }
}

fn read_notifications() -> Result<(TelegramStatus, Vec<TelegramNotice>), String> {
    unsafe { RoInitialize(RO_INIT_MULTITHREADED) }
        .map_err(|error| format!("无法初始化 Windows 通知：{error}"))?;
    let _apartment = WinRT;
    let listener = UserNotificationListener::Current()
        .map_err(|error| format!("Windows 通知监听不可用：{error}"))?;
    let access = listener
        .GetAccessStatus()
        .map_err(|error| format!("无法检查通知权限：{error}"))?;
    if access != UserNotificationListenerAccessStatus::Allowed {
        return Ok((
            if access == UserNotificationListenerAccessStatus::Denied {
                TelegramStatus::PermissionDenied
            } else {
                TelegramStatus::PermissionRequired
            },
            Vec::new(),
        ));
    }
    let operation = listener
        .GetNotificationsAsync(NotificationKinds::Toast)
        .map_err(|error| format!("无法读取 Windows 通知：{error}"))?;
    let notifications =
        pollster::block_on(operation).map_err(|error| format!("无法读取 Windows 通知：{error}"))?;
    let mut items = Vec::new();
    for notification in notifications {
        if let Ok(Some(item)) = read_telegram_notification(&notification) {
            items.push(item);
        }
    }
    Ok((TelegramStatus::Listening, items))
}

fn is_telegram_app_id(app_id: &str) -> bool {
    let app_id = app_id.to_ascii_lowercase();
    app_id == "telegram.telegramdesktop"
        || app_id == "telegram.telegramdesktop.store"
        || app_id
            == "telegrammessengerllp.telegramdesktop_t4vj0pshhgkwm!telegram.telegramdesktop.store"
        || app_id
            .strip_prefix("telegram.telegramdesktop.")
            .is_some_and(|hash| {
                hash.len() == 32 && hash.bytes().all(|byte| byte.is_ascii_hexdigit())
            })
}

fn read_telegram_notification(
    notification: &UserNotification,
) -> windows::core::Result<Option<TelegramNotice>> {
    let app_id = notification.AppInfo()?.AppUserModelId()?.to_string_lossy();
    if !is_telegram_app_id(&app_id) {
        return Ok(None);
    }
    let id = notification.Id()?;
    let ticks = notification.CreationTime()?.UniversalTime;
    let mut parts = Vec::new();
    if let Ok(elements) = notification
        .Notification()?
        .Visual()?
        .GetBinding(&KnownNotificationBindings::ToastGeneric()?)
        .and_then(|binding| binding.GetTextElements())
    {
        for element in elements {
            if let Ok(text) = element.Text() {
                parts.push(text.to_string_lossy());
            }
        }
    }
    let title = parts
        .first()
        .filter(|text| !text.trim().is_empty())
        .cloned()
        .unwrap_or_else(|| "Telegram".into());
    let body = parts.iter().skip(1).cloned().collect::<Vec<_>>().join("\n");
    Ok(Some(TelegramNotice {
        id: format!("telegram:{id}:{ticks}"),
        title: title.chars().take(120).collect(),
        body: body.chars().take(1000).collect(),
        created_at: ticks / 10_000 - 11_644_473_600_000,
    }))
}
