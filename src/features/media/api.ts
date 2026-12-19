import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";

// 与 src-tauri/src/media_control/service.rs 中的 MediaState、MediaSessionInfo、AudioLevel 对应。
export type MediaPlaybackStatus = "unavailable" | "playing" | "paused";

export type MediaRepeatMode = "none" | "track" | "list" | "unknown";

export type MediaSessionInfo = {
  id: string;
  label: string;
  playing: boolean;
};

export type MediaState = {
  available: boolean;
  audioActive: boolean;
  audioPeak: number;
  playbackStatus: MediaPlaybackStatus;
  title: string | null;
  artist: string | null;
  album: string | null;
  thumbnail: string | null;
  positionMs: number;
  durationMs: number;
  canSeek: boolean;
  canNext: boolean;
  canPrevious: boolean;
  shuffleActive: boolean | null;
  canShuffle: boolean;
  repeatMode: MediaRepeatMode;
  canRepeat: boolean;
  volume: number;
  sourceApp: string | null;
  activeSessionId: string | null;
  sessions: MediaSessionInfo[];
  updatedAt: number;
};

export type AudioLevel = {
  active: boolean;
  peak: number;
  updatedAt: number;
};

export type MediaCommand = "media_play_pause" | "media_next" | "media_previous";

export function getMediaState(target: string | undefined) {
  return invoke<MediaState>("get_media_state", { target });
}

export function sendMediaCommand(command: MediaCommand, target: string | undefined) {
  return invoke<MediaState>(command, { target });
}

export function getAudioLevel() {
  return invoke<AudioLevel>("get_audio_level");
}

export type NeteasePluginStatus = {
  state: "none" | "loaderOnly" | "installed" | "foreignLoader" | "unknown";
  supported: boolean;
  tested: boolean;
  version: string | null;
  arch: "x64" | "x86" | null;
  installDir: string | null;
  running: boolean;
  legacyInfLink: boolean;
  pluginDir: string;
};

export type MediaPluginErrorKind = "Unsupported" | "NeedsClose" | "LegacyConflict" | "HashMismatch"
  | "Network" | "UserDeclined" | "Busy" | "Io" | "Blocked" | "DriveUnavailable" | "LoaderExists";

export type MediaPluginError = {
  kind: MediaPluginErrorKind;
  detail: string;
};

export type MediaPluginProgress = {
  stage: "downloading" | "verifying" | "copying" | "done" | "error";
  detail?: string | null;
};

export type MediaPluginResult = {
  keptForeignLoader: boolean;
  preservedFiles: string[];
};

export type MediaPluginManualInstall = {
  staged: string;
  targetDir: string;
};

export const MEDIA_PLUGIN_PROGRESS_EVENT = "media-plugin-progress";

export function getNeteasePluginStatus() {
  return invoke<NeteasePluginStatus>("netease_plugin_status");
}

export function installNeteasePlugin() {
  return invoke<MediaPluginResult>("install_netease_plugin");
}

export function uninstallNeteasePlugin() {
  return invoke<MediaPluginResult>("uninstall_netease_plugin");
}

export function prepareNeteaseManualInstall() {
  return invoke<MediaPluginManualInstall>("prepare_netease_manual_install");
}

export function closeNetease(relaunch: boolean) {
  return invoke<void>("close_netease", { relaunch });
}

export function listenMediaPluginProgress(handler: (progress: MediaPluginProgress) => void): Promise<UnlistenFn> {
  return listen<MediaPluginProgress>(MEDIA_PLUGIN_PROGRESS_EVENT, (event) => handler(event.payload));
}
