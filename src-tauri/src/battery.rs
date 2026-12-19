//! Laptop battery status from the Windows power subsystem (no polling helper process).

use serde::Serialize;
use windows::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BatteryStatus {
    supported: bool,
    percent: Option<u8>,
    charging: bool,
    plugged_in: bool,
}

#[tauri::command]
pub fn get_battery_status() -> Result<BatteryStatus, String> {
    let mut status = SYSTEM_POWER_STATUS::default();
    unsafe { GetSystemPowerStatus(&mut status) }
        .map_err(|error| format!("无法读取电池状态：{error}"))?;
    let percent = (status.BatteryLifePercent <= 100).then_some(status.BatteryLifePercent);
    let charging = status.BatteryFlag & 8 != 0;
    let supported = percent.is_some() && status.BatteryFlag != 128 && status.BatteryFlag != 255;
    Ok(BatteryStatus {
        supported,
        percent: supported.then_some(percent.unwrap_or(0)),
        charging,
        plugged_in: status.ACLineStatus == 1,
    })
}
