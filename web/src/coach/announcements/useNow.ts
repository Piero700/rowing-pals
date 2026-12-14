import { useEffect, useState } from "react";

/** The current moment, kept fresh while the page stays open: a minute-by-minute tick, and again when the tab is shown or
 * focused. "On the Feed now" is judged against it, so an announcement that ends while the page is open drops to "ended".
 * `fixed` pins the clock for a screen's tests. */
export function useNow(fixed?: Date): Date {
  const [now, setNow] = useState(() => fixed ?? new Date());
  useEffect(() => {
    if (fixed) {
      setNow(fixed);
      return;
    }
    const sync = () => {
      if (document.visibilityState === "visible") setNow(new Date());
    };
    sync();
    const timer = window.setInterval(sync, 60_000);
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("focus", sync);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("focus", sync);
    };
  }, [fixed]);
  return now;
}
