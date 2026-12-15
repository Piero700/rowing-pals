/** Which boats a cox sees in their week (decision 131), kept in this browser, as the iPhone keeps its own. */
export type CoxBoats = "mine" | "every";

const KEY = "coxBoats";

export function loadCoxBoats(): CoxBoats {
  try {
    return localStorage.getItem(KEY) === "mine" ? "mine" : "every";
  } catch {
    return "every";
  }
}

export function saveCoxBoats(value: CoxBoats): void {
  try {
    localStorage.setItem(KEY, value);
  } catch {
    // Storage is off: the choice lasts until the page closes.
  }
}
