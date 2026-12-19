import { invoke } from "@tauri-apps/api/core";

export type BatteryStatus = {
  supported: boolean;
  percent: number | null;
  charging: boolean;
  pluggedIn: boolean;
};

export function getBatteryStatus() {
  return invoke<BatteryStatus>("get_battery_status");
}
