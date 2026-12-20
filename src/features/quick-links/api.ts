import { invoke } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import { normalizeQuickLinkUrl } from "./quickLinks.ts";

export type OpenQuickLinkResult = { ok: true } | { ok: false; reason: "invalid" | "failed" };

/** Hand the URL to the OS, which opens it in the user's default browser. */
export async function openQuickLink(url: string): Promise<OpenQuickLinkResult> {
  const target = normalizeQuickLinkUrl(url);
  if (!target) return { ok: false, reason: "invalid" };
  try {
    await openUrl(target);
    return { ok: true };
  } catch {
    return { ok: false, reason: "failed" };
  }
}

export async function openLocalQuickLink(path: string): Promise<OpenQuickLinkResult> {
  if (!path.trim()) return { ok: false, reason: "invalid" };
  try {
    await invoke("open_local_quick_link", { path });
    return { ok: true };
  } catch {
    return { ok: false, reason: "failed" };
  }
}

export type LocalQuickLinkPick = {
  path: string;
  name: string;
  iconDataUrl: string | null;
};

export function pickLocalQuickLink() {
  return invoke<LocalQuickLinkPick | null>("pick_local_quick_link");
}

export type FetchedQuickLinkIcon = {
  mime: string;
  dataUrl: string;
};

export function fetchQuickLinkIcon(url: string) {
  return invoke<FetchedQuickLinkIcon | null>("fetch_quick_link_icon", { url });
}
