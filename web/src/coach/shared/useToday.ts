import { useEffect, useState } from "react";
import { dayText } from "../rules/calendarRules";

/** The viewer's local day as "YYYY-MM-DD". It moves on when the tab becomes visible or gains focus on a new day (a tab left
 * open past midnight), as Needs doing's day roll-over does. `now` fixes the clock for a screen's tests. */
export function useToday(now?: Date): string {
  const read = () => dayText(now ?? new Date());
  const [today, setToday] = useState(read);
  useEffect(() => {
    const sync = () => {
      if (document.visibilityState === "visible") setToday(read());
    };
    sync();
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("focus", sync);
    return () => {
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("focus", sync);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now]);
  return today;
}
