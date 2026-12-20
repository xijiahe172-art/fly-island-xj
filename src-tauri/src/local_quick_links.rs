//! Local app shortcuts for Quick Links: choose a file, open it with its Windows handler,
//! and read the app icon once while picking. No background process is kept.

use base64::{engine::general_purpose::STANDARD, Engine};
use serde::Serialize;
use std::{os::windows::process::CommandExt, process::Command};
use tauri::AppHandle;
use tauri_plugin_opener::OpenerExt;

const CREATE_NO_WINDOW: u32 = 0x08000000;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalQuickLinkPick {
    path: String,
    name: String,
    icon_data_url: Option<String>,
}

#[tauri::command]
pub fn open_local_quick_link(app: AppHandle, path: String) -> Result<(), String> {
    let path = path.trim();
    if path.is_empty() {
        return Err("路径为空。".to_string());
    }
    if !std::path::Path::new(path).exists() {
        return Err("找不到这个程序或文件，路径可能已经改变。".to_string());
    }
    app.opener()
        .open_path(path, None::<&str>)
        .map_err(|error| format!("无法打开这个项目：{error}"))
}

#[tauri::command]
pub async fn pick_local_quick_link() -> Result<Option<LocalQuickLinkPick>, String> {
    tauri::async_runtime::spawn_blocking(pick_local_quick_link_blocking)
        .await
        .map_err(|error| format!("文件选择任务失败：{error}"))?
}

fn pick_local_quick_link_blocking() -> Result<Option<LocalQuickLinkPick>, String> {
    let script = r#"
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices;
public static class IslandIcon {
  [DllImport("user32.dll", CharSet=CharSet.Unicode, SetLastError=true)]
  public static extern uint PrivateExtractIcons(string file, int index, int cx, int cy, out IntPtr hicon, out uint iconid, uint icons, uint flags);
  [DllImport("user32.dll")] public static extern bool DestroyIcon(IntPtr hicon);
}
'@
$dlg = New-Object System.Windows.Forms.OpenFileDialog
$dlg.Title = '选择本地应用或快捷方式'
$dlg.Filter = '程序和快捷方式 (*.exe;*.lnk;*.bat;*.cmd;*.msi)|*.exe;*.lnk;*.bat;*.cmd;*.msi|所有文件 (*.*)|*.*'
$dlg.CheckFileExists = $true
$dlg.RestoreDirectory = $true
if ($dlg.ShowDialog() -ne [System.Windows.Forms.DialogResult]::OK) { exit 0 }
$path = $dlg.FileName
$name = [IO.Path]::GetFileNameWithoutExtension($path)
$icon = $null
foreach ($size in 256,128,64,48,32) {
  try {
    $h = [IntPtr]::Zero; $iconId = 0
    $count = [IslandIcon]::PrivateExtractIcons($path, 0, $size, $size, [ref]$h, [ref]$iconId, 1, 0)
    if ($count -gt 0 -and $h -ne [IntPtr]::Zero) {
      try {
        $ico = [System.Drawing.Icon]::FromHandle($h)
        $bmp = $ico.ToBitmap()
        $ms = New-Object IO.MemoryStream
        $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
        $icon = 'data:image/png;base64,' + [Convert]::ToBase64String($ms.ToArray())
        $ms.Dispose(); $bmp.Dispose(); $ico.Dispose()
      } finally { [IslandIcon]::DestroyIcon($h) | Out-Null }
      if ($icon) { break }
    }
  } catch {}
}
if (-not $icon) {
  try {
    $ico = [System.Drawing.Icon]::ExtractAssociatedIcon($path)
    if ($ico) {
      $bmp = $ico.ToBitmap()
      $ms = New-Object IO.MemoryStream
      $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
      $icon = 'data:image/png;base64,' + [Convert]::ToBase64String($ms.ToArray())
      $ms.Dispose(); $bmp.Dispose(); $ico.Dispose()
    }
  } catch {
  }
}
[Console]::Out.Write((@{path=$path;name=$name;iconDataUrl=$icon} | ConvertTo-Json -Compress))
"#;
    let mut encoded = Vec::with_capacity(script.len() * 2 + 2);
    for unit in script.encode_utf16() {
        encoded.extend_from_slice(&unit.to_le_bytes());
    }
    let encoded = STANDARD.encode(encoded);
    let output = Command::new("powershell.exe")
        .args(["-NoProfile", "-STA", "-EncodedCommand", &encoded])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map_err(|error| format!("无法打开文件选择窗口：{error}"))?;
    if !output.status.success() {
        return Err(String::from_utf8_lossy(&output.stderr).trim().to_string());
    }
    let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
    if stdout.is_empty() {
        return Ok(None);
    }
    let value: serde_json::Value = serde_json::from_str(&stdout)
        .map_err(|error| format!("无法读取所选文件：{error}"))?;
    let path = value.get("path").and_then(|part| part.as_str()).unwrap_or("");
    if path.is_empty() {
        return Ok(None);
    }
    let name = value
        .get("name")
        .and_then(|part| part.as_str())
        .filter(|part| !part.is_empty())
        .unwrap_or("本地应用");
    let icon_data_url = value
        .get("iconDataUrl")
        .and_then(|part| part.as_str())
        .filter(|part| part.starts_with("data:image/"))
        .map(str::to_string);
    Ok(Some(LocalQuickLinkPick {
        path: path.to_string(),
        name: name.to_string(),
        icon_data_url,
    }))
}
