// Which version of the coach web app this browser shows. Order: the address's ?version= (kept for this tab only),
// then the choice stored on this browser, then the old version. Storage may be blocked (private mode): never throw.
export type CoachVersion = "old" | "new";

const STORED_KEY = "rp.coach.version";
const TAB_KEY = "rp.coach.version.tab";

const isVersion = (v: unknown): v is CoachVersion => v === "old" || v === "new";

function get(store: () => Storage, key: string): string | null {
  try {
    return store().getItem(key);
  } catch {
    return null;
  }
}

export function readVersion(search: string): CoachVersion {
  const param = new URLSearchParams(search).get("version");
  if (isVersion(param)) {
    try {
      sessionStorage.setItem(TAB_KEY, param);
    } catch {
      // Blocked: the param applies to this load only.
    }
    return param;
  }
  const tab = get(() => sessionStorage, TAB_KEY);
  if (isVersion(tab)) return tab;
  const stored = get(() => localStorage, STORED_KEY);
  return isVersion(stored) ? stored : "old";
}

/** A choice made with the switch: kept on this browser, and it replaces any ?version= kept for this tab. */
export function storeVersion(v: CoachVersion): void {
  try {
    localStorage.setItem(STORED_KEY, v);
  } catch {
    // Blocked: the choice lasts until the page closes.
  }
  try {
    sessionStorage.removeItem(TAB_KEY);
  } catch {
    // Nothing to clear.
  }
}
