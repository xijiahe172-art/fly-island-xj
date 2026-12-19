import { useState } from "react";
import { openPath, openUrl } from "@tauri-apps/plugin-opener";
import { useTranslation } from "../../i18n";
import { useNeteasePlugin } from "./useNeteasePlugin";
import { NeteasePluginFeedback, pluginBusyLabel } from "./NeteasePluginFeedback";

const INFLINK_URL = "https://github.com/apoint123/inflink-rs";
const CHROMATIC_URL = "https://github.com/std-microblock/chromatic";

export function NeteasePluginSection() {
  const t = useTranslation();
  const text = t.music.plugin;
  const plugin = useNeteasePlugin();
  const [confirm, setConfirm] = useState(false);
  const state = plugin.status?.state;
  const removable = plugin.result ? !plugin.removed : state === "installed" || state === "loaderOnly";
  const label = pluginBusyLabel(plugin, text)
    ?? (removable ? (confirm ? text.confirmRemove : text.uninstall) : plugin.error ? text.retry : text.install);
  const supported = plugin.status?.supported !== false;
  const stateLine = plugin.status
    ? [text.states[plugin.status.state],
        !supported ? `${text.unsupported} ${plugin.status.version ?? ""}` : plugin.status.tested ? null : text.untested,
      ].filter(Boolean).join(" · ")
    : null;

  return (
    <div className="netease-plugin-section">
      <div className="netease-plugin-section__head">
        <strong>{text.title}</strong>
        <span>{plugin.status?.running ? "运行中" : ""}</span>
      </div>
      {stateLine && <p className="netease-plugin-section__state">{stateLine}</p>}
      <div className="netease-plugin-section__buttons">
        <button
          type="button"
          className="netease-plugin-section__primary"
          disabled={plugin.busy || (!removable && !supported)}
          onClick={() => {
            if (!removable) {
              void plugin.install();
              return;
            }
            if (!confirm) {
              setConfirm(true);
              return;
            }
            setConfirm(false);
            void plugin.uninstall();
          }}
        >
          {label}
        </button>
        {!removable && supported && (
          <button
            type="button"
            className="netease-plugin-section__secondary"
            disabled={plugin.busy}
            onClick={() => void plugin.manual()}
          >
            {text.manual}
          </button>
        )}
        <button
          type="button"
          className="netease-plugin-section__link"
          onClick={() => {
            void openUrl(INFLINK_URL).catch(() => {});
          }}
        >
          {text.details}
        </button>
      </div>
      {!plugin.result && !plugin.error && !plugin.busy && supported && (
        <p className="netease-plugin-section__hint">{text.disclosure}</p>
      )}
      <NeteasePluginFeedback
        plugin={plugin}
        className="netease-plugin-section__feedback"
        actionClassName="netease-plugin-section__inline-action"
      />
      {plugin.status?.state === "installed" && (
        <button
          type="button"
          className="netease-plugin-section__path"
          title={plugin.status.pluginDir}
          onClick={() => void openPath(plugin.status?.pluginDir ?? "").catch(() => {})}
        >
          {text.openPlugins}
        </button>
      )}
      <p className="netease-plugin-section__license">
        {text.license}{" "}
        <button type="button" onClick={() => void openUrl(INFLINK_URL).catch(() => {})}>InfLink-rs</button>
        {" / "}
        <button type="button" onClick={() => void openUrl(CHROMATIC_URL).catch(() => {})}>BetterNCM</button>
      </p>
    </div>
  );
}
