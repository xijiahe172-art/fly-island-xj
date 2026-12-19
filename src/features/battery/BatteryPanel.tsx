import { useCallback, useEffect, useState } from "react";
import { Battery, BatteryCharging, BatteryFull, BatteryLow, BatteryMedium, RefreshCcw, Smartphone } from "lucide-react";
import { useTranslation } from "../../i18n";
import { getBatteryStatus, type BatteryStatus } from "./api";
import "./BatteryPanel.css";

function BatteryGlyph({ status }: { status: BatteryStatus }) {
  if (status.charging) return <BatteryCharging size={26} strokeWidth={1.9} />;
  const percent = status.percent ?? 0;
  if (percent >= 80) return <BatteryFull size={26} strokeWidth={1.9} />;
  if (percent >= 40) return <BatteryMedium size={26} strokeWidth={1.9} />;
  if (status.percent !== null) return <BatteryLow size={26} strokeWidth={1.9} />;
  return <Battery size={26} strokeWidth={1.9} />;
}

export function BatteryPanel() {
  const t = useTranslation();
  const [status, setStatus] = useState<BatteryStatus | null>(null);
  const [error, setError] = useState("");

  const refresh = useCallback(() => {
    void getBatteryStatus()
      .then((next) => {
        setStatus(next);
        setError("");
      })
      .catch((failure) => setError(String(failure)));
  }, []);

  useEffect(() => {
    refresh();
    const timer = window.setInterval(refresh, 15_000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const percent = status?.percent;
  return (
    <div className="battery-panel">
      <header className="battery-panel__head">
        <span>{t.battery.title}</span>
        <button type="button" title={t.common.refresh} aria-label={t.common.refresh} onClick={refresh}>
          <RefreshCcw size={14} />
        </button>
      </header>
      <section className="battery-panel__laptop">
        <div className="battery-panel__glyph">
          {status ? <BatteryGlyph status={status} /> : <Battery size={26} strokeWidth={1.9} />}
        </div>
        <div className="battery-panel__copy">
          <strong>{t.battery.laptop}</strong>
          {status?.supported && percent !== null ? (
            <>
              <div className="battery-panel__percent-row">
                <span className="battery-panel__percent">{percent}%</span>
                <span>{status.charging ? t.battery.charging : status.pluggedIn ? t.battery.plugged : t.battery.discharging}</span>
              </div>
              <div className="battery-panel__bar" aria-hidden="true">
                <i style={{ width: `${percent}%` }} className={status.charging ? "battery-panel__bar--charging" : ""} />
              </div>
            </>
          ) : (
            <span className="battery-panel__empty">{status ? t.battery.unsupported : t.battery.loading}</span>
          )}
        </div>
      </section>
      <section className="battery-panel__wireless">
        <Smartphone size={17} strokeWidth={1.8} />
        <div>
          <strong>{t.battery.wireless}</strong>
          <span>{t.battery.wirelessEmpty}</span>
        </div>
      </section>
      {error && <p className="battery-panel__error" role="alert">{error}</p>}
    </div>
  );
}
