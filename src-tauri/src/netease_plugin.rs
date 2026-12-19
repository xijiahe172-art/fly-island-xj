//! NetEase Cloud Music compatibility plugin (BetterNCM loader + InfLink-rs).
//! The plugin is user-writable; the loader in the NetEase folder is copied through one
//! UAC-elevated PowerShell helper. Every written file is recorded with its hash so uninstall
//! only removes files this module installed.

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    fs,
    io::Read,
    os::windows::process::CommandExt,
    path::{Path, PathBuf},
    process::Command,
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};
use tauri::{AppHandle, Emitter, Manager};
use windows::{
    core::BOOL,
    Win32::{
        Foundation::{HWND, LPARAM},
        UI::WindowsAndMessaging::EnumWindows,
    },
};

const CREATE_NO_WINDOW: u32 = 0x0800_0000;
const PROGRESS_EVENT: &str = "media-plugin-progress";
const LOADER_FILE: &str = "msimg32.dll";
const PLUGIN_FILE: &str = "InfLink-rs.plugin";
const LOADER_X64_SHA: &str = "a7c77af418d7940e63faa58ea036fba1f4baad497947109ea52ed78c8e86608f";
const LOADER_X64_URL: &str = "https://github.com/std-microblock/chromatic/releases/download/1.3.4/BetterNCMII.dll";
const PLUGIN_SHA: &str = "7d0b7b863b072a99b88eb614c788099315e690920889aaca22685d3663661468";
const PLUGIN_URL: &str = "https://github.com/apoint123/inflink-rs/releases/download/v3.4.0/InfLink-rs.plugin";

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PluginError {
    kind: &'static str,
    detail: String,
}

impl PluginError {
    fn new(kind: &'static str, detail: impl Into<String>) -> Self {
        Self { kind, detail: detail.into() }
    }
}

impl From<std::io::Error> for PluginError {
    fn from(error: std::io::Error) -> Self {
        Self::new("Io", error.to_string())
    }
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct Progress {
    stage: &'static str,
    detail: Option<String>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NeteasePluginStatus {
    state: &'static str,
    supported: bool,
    tested: bool,
    version: Option<String>,
    arch: Option<&'static str>,
    install_dir: Option<String>,
    running: bool,
    legacy_inf_link: bool,
    plugin_dir: String,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OperationResult {
    kept_foreign_loader: bool,
    preserved_files: Vec<String>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ManualInstall {
    staged: String,
    target_dir: String,
}

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct InstalledFile {
    path: String,
    sha256: String,
}

#[derive(Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Record {
    version: u32,
    files: Vec<InstalledFile>,
    installed_at: u64,
}

struct ExeSearch {
    path: Option<String>,
}

unsafe extern "system" fn find_cloudmusic(window: HWND, context: LPARAM) -> BOOL {
    let search = &mut *(context.0 as *mut ExeSearch);
    if search.path.is_some() {
        return true.into();
    }
    let process_id = crate::win32::process::window_process_id(window);
    if let Some(path) = crate::win32::process::image_path(process_id) {
        if path.to_ascii_lowercase().ends_with("cloudmusic.exe") {
            search.path = Some(path);
        }
    }
    true.into()
}

fn executable() -> Option<PathBuf> {
    let mut search = ExeSearch { path: None };
    unsafe {
        let _ = EnumWindows(
            Some(find_cloudmusic),
            LPARAM((&mut search as *mut ExeSearch) as isize),
        );
    }
    search.path.map(PathBuf::from)
}

fn running() -> bool {
    executable().is_some()
}

fn profile_dir() -> PathBuf {
    std::env::var_os("BETTERNCM_PROFILE")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from(r"C:\betterncm"))
}

fn hash_file(path: &Path) -> std::io::Result<String> {
    let mut file = fs::File::open(path)?;
    let mut digest = Sha256::new();
    let mut buffer = [0u8; 65536];
    loop {
        let count = file.read(&mut buffer)?;
        if count == 0 {
            break;
        }
        digest.update(&buffer[..count]);
    }
    Ok(format!("{:x}", digest.finalize()))
}

fn hash_matches(path: &Path, expected: &str) -> bool {
    hash_file(path).is_ok_and(|hash| hash == expected)
}

fn arch(exe: &Path) -> Option<&'static str> {
    let mut header = Vec::with_capacity(4096);
    fs::File::open(exe).ok()?.take(4096).read_to_end(&mut header).ok()?;
    if header.get(..2)? != b"MZ" {
        return None;
    }
    let offset = u32::from_le_bytes(header.get(60..64)?.try_into().ok()?) as usize;
    let machine = header.get(offset..offset + 6)?;
    if &machine[..4] != b"PE\0\0" {
        return None;
    }
    match u16::from_le_bytes([machine[4], machine[5]]) {
        0x8664 => Some("x64"),
        0x14c => Some("x86"),
        _ => None,
    }
}

fn version(exe: &Path) -> Option<String> {
    let escaped = exe.to_string_lossy().replace('\'', "''");
    let script = format!("(Get-Item -LiteralPath '{escaped}').VersionInfo.FileVersion");
    let output = Command::new("powershell.exe")
        .args(["-NoProfile", "-Command", &script])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .ok()?;
    if !output.status.success() {
        return None;
    }
    let text = String::from_utf8_lossy(&output.stdout);
    let version: String = text
        .trim()
        .chars()
        .take_while(|c| c.is_ascii_digit() || *c == '.')
        .collect();
    (!version.is_empty()).then_some(version)
}

fn supports(version: Option<&str>, arch: Option<&str>) -> (bool, bool) {
    let Some(version) = version else {
        return (false, false);
    };
    let parts: Vec<u32> = version
        .split('.')
        .map(|part| part.parse::<u32>().unwrap_or(0))
        .collect();
    if parts.len() < 3 {
        return (false, false);
    }
    let supported = arch == Some("x64") && parts[0] == 3;
    let tested = supported && ((3, 1, 20)..=(3, 1, 41)).contains(&(parts[0], parts[1], parts[2]));
    (supported, tested)
}

fn status_inner() -> NeteasePluginStatus {
    let exe = executable();
    let version_value = exe.as_deref().and_then(version);
    let arch_value = exe.as_deref().and_then(arch);
    let install_dir = exe.as_deref().and_then(|path| path.parent().map(Path::to_path_buf));
    let is_store_package = install_dir
        .as_deref()
        .map(|dir| dir.to_string_lossy().to_lowercase().contains("\\windowsapps\\"))
        .unwrap_or(false);
    let (supported, tested) = if is_store_package {
        (false, false)
    } else {
        supports(version_value.as_deref(), arch_value)
    };
    let plugin_dir = profile_dir().join("plugins");
    let mut legacy = false;
    if let Ok(entries) = fs::read_dir(&plugin_dir) {
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().to_ascii_lowercase();
            if name.contains("inflink") && name != LOADER_FILE && name != PLUGIN_FILE.to_ascii_lowercase() {
                legacy = true;
            }
        }
    }
    let state = match install_dir.as_deref() {
        Some(dir) => {
            let loader = dir.join(LOADER_FILE);
            if loader.exists() {
                if hash_matches(&loader, LOADER_X64_SHA) {
                    if plugin_dir.join(PLUGIN_FILE).is_file() { "installed" } else { "loaderOnly" }
                } else {
                    "foreignLoader"
                }
            } else {
                "none"
            }
        }
        None => "unknown",
    };
    NeteasePluginStatus {
        state,
        supported,
        tested,
        version: version_value,
        arch: arch_value,
        install_dir: install_dir.map(|dist| dist.to_string_lossy().to_string()),
        running: exe.is_some(),
        legacy_inf_link: legacy,
        plugin_dir: plugin_dir.to_string_lossy().to_string(),
    }
}

fn app_data(app: &AppHandle) -> Result<PathBuf, PluginError> {
    app.path()
        .app_data_dir()
        .map_err(|error| PluginError::new("Io", error.to_string()))
}

fn emit(app: &AppHandle, stage: &'static str) {
    let _ = app.emit(PROGRESS_EVENT, Progress { stage, detail: None });
}

fn record_path(data: &Path) -> PathBuf {
    data.join("media-plugins.json")
}

fn read_record(path: &Path) -> Record {
    fs::read(path)
        .ok()
        .and_then(|bytes| serde_json::from_slice::<Record>(&bytes).ok())
        .filter(|record| record.version == 1)
        .unwrap_or_default()
}

fn write_record(path: &Path, record: &Record) -> Result<(), PluginError> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    let temp = path.with_extension("tmp");
    fs::write(&temp, serde_json::to_vec_pretty(record).map_err(|error| PluginError::new("Io", error.to_string()))?)?;
    fs::rename(temp, path)?;
    Ok(())
}

fn remember(record_path: &Path, record: &mut Record, path: PathBuf, sha256: &str) -> Result<(), PluginError> {
    let text = path.to_string_lossy().to_string();
    record.files.retain(|file| file.path != text);
    record.files.push(InstalledFile { path: text, sha256: sha256.to_string() });
    write_record(record_path, record)
}

fn open_record(data: &Path) -> Result<(PathBuf, Record), PluginError> {
    fs::create_dir_all(data)?;
    let path = record_path(data);
    let mut record = read_record(&path);
    record.version = 1;
    record.installed_at = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs();
    Ok((path, record))
}

async fn download_asset(
    client: &reqwest::Client,
    directory: &Path,
    name: &str,
    url: &str,
    sha256: &str,
    size: u64,
) -> Result<PathBuf, PluginError> {
    fs::create_dir_all(directory)?;
    let target = directory.join(name);
    if fs::metadata(&target).is_ok_and(|meta| meta.len() == size) && hash_matches(&target, sha256) {
        return Ok(target);
    }
    let candidates = [
        url.to_string(),
        format!("https://ghfast.top/{url}"),
        format!("https://gh-proxy.com/{url}"),
    ];
    let mut bytes = None;
    let mut last_error = String::from("No download source");
    for candidate in candidates {
        let response = match client.get(&candidate).send().await {
            Ok(response) => response,
            Err(error) => {
                last_error = error.to_string();
                continue;
            }
        };
        let response = match response.error_for_status() {
            Ok(response) => response,
            Err(error) => {
                last_error = error.to_string();
                continue;
            }
        };
        let candidate_bytes = match response.bytes().await {
            Ok(bytes) => bytes,
            Err(error) => {
                last_error = error.to_string();
                continue;
            }
        };
        if candidate_bytes.len() as u64 != size {
            last_error = format!("{} size mismatch", name);
            continue;
        }
        let digest = Sha256::digest(&candidate_bytes);
        if format!("{digest:x}") != sha256 {
            last_error = format!("{} SHA256 mismatch", name);
            continue;
        }
        bytes = Some(candidate_bytes);
        break;
    }
    let bytes = bytes.ok_or_else(|| PluginError::new("Network", last_error))?;
    let temp = directory.join(format!("{name}.download"));
    fs::write(&temp, &bytes)?;
    if target.exists() {
        fs::remove_file(&target)?;
    }
    fs::rename(&temp, &target)?;
    Ok(target)
}

fn ps_quote(path: &Path) -> String {
    path.to_string_lossy().replace('\'', "''")
}

fn run_elevated_helper(
    data: &Path,
    action: &str,
    source: Option<&Path>,
    target: &Path,
    sha256: &str,
) -> Result<(), PluginError> {
    fs::create_dir_all(data)?;
    let nonce = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos();
    let script = data.join(format!("netease-plugin-helper-{nonce}.ps1"));
    let launcher = data.join(format!("netease-plugin-launch-{nonce}.ps1"));
    let report = data.join(format!("netease-plugin-helper-{nonce}.txt"));
    let launcher_error = data.join(format!("netease-plugin-launch-{nonce}.txt"));
    let source_line = source
        .map(|path| format!("$source = '{}'", ps_quote(path)))
        .unwrap_or_default();
    let copy_code = if action == "copy" {
        format!(
            "if (Test-Path -LiteralPath $target) {{ throw 'target already exists' }}\nif ((Get-FileHash -LiteralPath $source -Algorithm SHA256).Hash.ToLower() -ne '{sha256}') {{ throw 'source hash mismatch' }}\nCopy-Item -LiteralPath $source -Destination $target -Force\nif ((Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash.ToLower() -ne '{sha256}') {{ throw 'target hash mismatch' }}"
        )
    } else {
        format!(
            "if ((Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash.ToLower() -ne '{sha256}') {{ throw 'target hash mismatch' }}\nRemove-Item -LiteralPath $target -Force"
        )
    };
    let content = format!(
        "$ErrorActionPreference = 'Stop'\ntry {{\n$target = '{target}'\n{source_line}\n{copy_code}\nSet-Content -LiteralPath '{report}' -Value 'ok' -Encoding UTF8\n}} catch {{ Set-Content -LiteralPath '{report}' -Value ('err:' + $_.Exception.Message) -Encoding UTF8; exit 1 }}\n",
        target = ps_quote(target),
        report = ps_quote(&report),
    );
    fs::write(&script, content)?;
    let script_escaped = ps_quote(&script);
    let launcher_content = format!(
        "$ErrorActionPreference = 'Stop'\ntry {{\n$p = Start-Process -FilePath 'powershell.exe' -Verb RunAs -Wait -PassThru -ArgumentList @('-NoProfile','-ExecutionPolicy','Bypass','-File','{script_escaped}')\nexit $p.ExitCode\n}} catch {{\nSet-Content -LiteralPath '{launcher_error}' -Value $_.Exception.Message -Encoding UTF8\nexit 1\n}}\n",
        launcher_error = ps_quote(&launcher_error),
    );
    fs::write(&launcher, launcher_content)?;
    let output = Command::new("powershell.exe")
        .args(["-NoProfile", "-ExecutionPolicy", "Bypass", "-File"])
        .arg(&launcher)
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map_err(|error| PluginError::new("Io", error.to_string()))?;
    let result = fs::read_to_string(&report).unwrap_or_default();
    let launch_error = fs::read_to_string(&launcher_error).unwrap_or_default();
    let _ = fs::remove_file(&script);
    let _ = fs::remove_file(&launcher);
    let _ = fs::remove_file(&report);
    let _ = fs::remove_file(&launcher_error);
    if result.trim() == "ok" {
        return Ok(());
    }
    if let Some(detail) = result.trim().strip_prefix("err:") {
        return Err(PluginError::new("Blocked", detail.to_string()));
    }
    let stderr = format!(
        "{} {}",
        launch_error.trim(),
        String::from_utf8_lossy(&output.stderr).trim()
    );
    let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
    Err(PluginError::new(
        "UserDeclined",
        format!("UAC 授权被取消或提权失败 {stderr} {stdout}").trim().to_string(),
    ))
}

#[tauri::command]
pub async fn netease_plugin_status() -> Result<NeteasePluginStatus, PluginError> {
    tauri::async_runtime::spawn_blocking(status_inner)
        .await
        .map_err(|error| PluginError::new("Io", error.to_string()))
}

#[tauri::command]
pub async fn install_netease_plugin(app: AppHandle) -> Result<OperationResult, PluginError> {
    let data = app_data(&app)?;
    emit(&app, "downloading");
    let status = tauri::async_runtime::spawn_blocking(status_inner)
        .await
        .map_err(|error| PluginError::new("Io", error.to_string()))?;
    let Some(install_dir) = status.install_dir.as_ref().map(PathBuf::from) else {
        return Err(PluginError::new("Unsupported", "找不到网易云安装目录，请先启动网易云"));
    };
    if !status.supported {
        return Err(PluginError::new("Unsupported", status.version.clone().unwrap_or_default()));
    }
    if status.legacy_inf_link {
        return Err(PluginError::new("LegacyConflict", status.plugin_dir.clone()));
    }
    let loader_target = install_dir.join(LOADER_FILE);
    let loader_exists = loader_target.exists();
    if loader_exists {
        if !hash_matches(&loader_target, LOADER_X64_SHA) {
            return Err(PluginError::new("LoaderExists", "网易云目录已有其它版本的 msimg32.dll，已保留原文件"));
        }
        if status.running {
            return Err(PluginError::new("NeedsClose", "cloudmusic.exe is running"));
        }
    }
    let client = reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(8))
        .timeout(Duration::from_secs(90))
        .user_agent("Fly-Island-MediaPlugins/1.0")
        .build()
        .map_err(|error| PluginError::new("Network", error.to_string()))?;
    let downloads = data.join("media-plugins").join("download");
    let loader_source = download_asset(&client, &downloads, "BetterNCMII.dll", LOADER_X64_URL, LOADER_X64_SHA, 1_204_224).await?;
    let plugin_source = download_asset(&client, &downloads, PLUGIN_FILE, PLUGIN_URL, PLUGIN_SHA, 1_637_976).await?;
    emit(&app, "verifying");
    let plugin_dir = PathBuf::from(&status.plugin_dir);
    fs::create_dir_all(&plugin_dir)?;
    let plugin_target = plugin_dir.join(PLUGIN_FILE);
    let plugin_existed = plugin_target.exists();
    if !hash_matches(&plugin_target, PLUGIN_SHA) {
        let temp = plugin_target.with_extension("plugin.tmp");
        fs::copy(&plugin_source, &temp)?;
        fs::rename(&temp, &plugin_target)?;
    }
    let (record_file, mut record) = open_record(&data)?;
    if !plugin_existed || !hash_matches(&plugin_target, PLUGIN_SHA) {
        remember(&record_file, &mut record, plugin_target.clone(), PLUGIN_SHA)?;
    }
    if !loader_exists {
        emit(&app, "copying");
        run_elevated_helper(&data, "copy", Some(&loader_source), &loader_target, LOADER_X64_SHA)?;
        remember(&record_file, &mut record, loader_target, LOADER_X64_SHA)?;
    }
    emit(&app, "done");
    Ok(OperationResult { kept_foreign_loader: false, preserved_files: Vec::new() })
}

#[tauri::command]
pub async fn uninstall_netease_plugin(app: AppHandle) -> Result<OperationResult, PluginError> {
    let data = app_data(&app)?;
    if running() {
        return Err(PluginError::new("NeedsClose", "cloudmusic.exe is running"));
    }
    emit(&app, "copying");
    let record_file = record_path(&data);
    let record = read_record(&record_file);
    let allowed_plugin = profile_dir().join("plugins").join(PLUGIN_FILE);
    let mut preserved = Vec::new();
    for file in record.files {
        let path = PathBuf::from(&file.path);
        if !path.exists() {
            continue;
        }
        let plugin_target = path == allowed_plugin && file.sha256 == PLUGIN_SHA;
        let loader_target = path.file_name().is_some_and(|name| name.eq_ignore_ascii_case(LOADER_FILE))
            && file.sha256 == LOADER_X64_SHA
            && path.parent().is_some_and(|parent| parent.join("cloudmusic.exe").is_file());
        if !plugin_target && !loader_target {
            preserved.push(file.path);
            continue;
        }
        if !hash_matches(&path, &file.sha256) {
            preserved.push(file.path);
            continue;
        }
        let removal = if loader_target {
            run_elevated_helper(&data, "remove", None, &path, &file.sha256)
        } else {
            fs::remove_file(&path).map_err(PluginError::from)
        };
        if removal.is_err() {
            preserved.push(file.path);
        }
    }
    let _ = fs::remove_file(&record_file);
    emit(&app, "done");
    Ok(OperationResult { kept_foreign_loader: false, preserved_files: preserved })
}

#[tauri::command]
pub async fn close_netease(relaunch: bool) -> Result<(), PluginError> {
    let exe = executable();
    if exe.is_some() {
        let _ = Command::new("taskkill")
            .args(["/F", "/T", "/IM", "cloudmusic.exe"])
            .creation_flags(CREATE_NO_WINDOW)
            .output();
        let deadline = Instant::now() + Duration::from_secs(5);
        while running() {
            if Instant::now() > deadline {
                return Err(PluginError::new("NeedsClose", "cloudmusic.exe did not exit"));
            }
            std::thread::sleep(Duration::from_millis(100));
        }
    }
    if relaunch {
        let exe = exe.ok_or_else(|| PluginError::new("Unsupported", "cloudmusic.exe not found"))?;
        let mut command = Command::new(&exe);
        if let Some(dir) = exe.parent() {
            command.current_dir(dir);
        }
        command.spawn().map_err(PluginError::from)?;
    }
    Ok(())
}

#[tauri::command]
pub async fn prepare_netease_manual_install(app: AppHandle) -> Result<ManualInstall, PluginError> {
    let data = app_data(&app)?;
    emit(&app, "downloading");
    let status = tauri::async_runtime::spawn_blocking(status_inner)
        .await
        .map_err(|error| PluginError::new("Io", error.to_string()))?;
    let Some(install_dir) = status.install_dir.as_ref().map(PathBuf::from) else {
        return Err(PluginError::new("Unsupported", "找不到网易云安装目录，请先启动网易云"));
    };
    if !status.supported {
        return Err(PluginError::new("Unsupported", status.version.clone().unwrap_or_default()));
    }
    let client = reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(8))
        .timeout(Duration::from_secs(90))
        .user_agent("Fly-Island-MediaPlugins/1.0")
        .build()
        .map_err(|error| PluginError::new("Network", error.to_string()))?;
    let downloads = data.join("media-plugins").join("download");
    let loader_source = download_asset(&client, &downloads, "BetterNCMII.dll", LOADER_X64_URL, LOADER_X64_SHA, 1_204_224).await?;
    let plugin_source = download_asset(&client, &downloads, PLUGIN_FILE, PLUGIN_URL, PLUGIN_SHA, 1_637_976).await?;
    emit(&app, "verifying");
    let profile = profile_dir();
    let plugin_dir = profile.join("plugins");
    fs::create_dir_all(&plugin_dir)?;
    let plugin_target = plugin_dir.join(PLUGIN_FILE);
    let plugin_existed = plugin_target.exists();
    if !hash_matches(&plugin_target, PLUGIN_SHA) {
        fs::copy(&plugin_source, &plugin_target)?;
    }
    let (record_file, mut record) = open_record(&data)?;
    if !plugin_existed || !hash_matches(&plugin_target, PLUGIN_SHA) {
        remember(&record_file, &mut record, plugin_target, PLUGIN_SHA)?;
    }
    let staging = data.join("media-plugins").join("manual");
    fs::create_dir_all(&staging)?;
    let staged = staging.join(LOADER_FILE);
    fs::copy(&loader_source, &staged)?;
    let target = install_dir.join(LOADER_FILE);
    if !target.exists() {
        remember(&record_file, &mut record, target.clone(), LOADER_X64_SHA)?;
    }
    emit(&app, "done");
    let _ = Command::new("explorer")
        .arg(format!("/select,{}", staged.display()))
        .spawn();
    let _ = Command::new("explorer").arg(install_dir.display().to_string()).spawn();
    Ok(ManualInstall {
        staged: staged.to_string_lossy().to_string(),
        target_dir: target.parent().map(|dir| dir.to_string_lossy().to_string()).unwrap_or_default(),
    })
}
