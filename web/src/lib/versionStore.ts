// Which version of a web page (the coach app or /go) this browser shows. Order: the address's ?version= (kept for
// this tab only), then the choice stored on this browser, then the old version. Storage may be blocked (private
// mode): never throw. Each page keeps its own keys, so switching one never switches the other.
export type WebVersion = "old" | "new";

const isVersion = (v: unknown): v is WebVersion => v === "old" || v === "new";

function get(store: () => Storage, key: string): string | null {
  try {
    return store().getItem(key);
  } catch {
    return null;
  }
}

export function versionStore(storedKey: string, tabKey: string) {
  function read(search: string): WebVersion {
    const param = new URLSearchParams(search).get("version");
    if (isVersion(param)) {
      try {
        sessionStorage.setItem(tabKey, param);
      } catch {
        // Blocked: the param applies to this load only.
      }
      return param;
    }
    const tab = get(() => sessionStorage, tabKey);
    if (isVersion(tab)) return tab;
    const stored = get(() => localStorage, storedKey);
    return isVersion(stored) ? stored : "old";
  }

  /** A choice made with the switch: kept on this browser, and it replaces any ?version= kept for this tab. */
  function store(v: WebVersion): void {
    try {
      localStorage.setItem(storedKey, v);
    } catch {
      // Blocked: the choice lasts until the page closes.
    }
    try {
      sessionStorage.removeItem(tabKey);
    } catch {
      // Nothing to clear.
    }
  }

  return { read, store };
}
