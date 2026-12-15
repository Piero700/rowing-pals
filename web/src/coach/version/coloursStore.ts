// Which colour palette the New version of the coach web app shows. Order: the address's ?colours= (kept for this tab only),
// then the choice stored on this browser, then palette A. Storage may be blocked (private mode): never throw.
export type CoachColours = "a" | "b";

const STORED_KEY = "rp.coach.colours";
const TAB_KEY = "rp.coach.colours.tab";

const isColours = (v: unknown): v is CoachColours => v === "a" || v === "b";

function get(store: () => Storage, key: string): string | null {
  try {
    return store().getItem(key);
  } catch {
    return null;
  }
}

export function readColours(search: string): CoachColours {
  const param = new URLSearchParams(search).get("colours");
  if (isColours(param)) {
    try {
      sessionStorage.setItem(TAB_KEY, param);
    } catch {
      // Blocked: the param applies to this load only.
    }
    return param;
  }
  const tab = get(() => sessionStorage, TAB_KEY);
  if (isColours(tab)) return tab;
  const stored = get(() => localStorage, STORED_KEY);
  return isColours(stored) ? stored : "a";
}

/** A choice made with the switch: kept on this browser, and it replaces any ?colours= kept for this tab. */
export function storeColours(c: CoachColours): void {
  try {
    localStorage.setItem(STORED_KEY, c);
  } catch {
    // Blocked: the choice lasts until the page closes.
  }
  try {
    sessionStorage.removeItem(TAB_KEY);
  } catch {
    // Nothing to clear.
  }
}
