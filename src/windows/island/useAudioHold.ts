import { useEffect, useState } from "react";

/** Keep the audio capsule visible until audio has been absent continuously for `holdMs`. */
export function useAudioHold(active: boolean, holdMs = 3000) {
  const [held, setHeld] = useState(active);

  useEffect(() => {
    if (active) {
      setHeld(true);
      return;
    }
    if (!held) return;
    const timer = window.setTimeout(() => setHeld(false), holdMs);
    return () => window.clearTimeout(timer);
  }, [active, held, holdMs]);

  return held;
}
