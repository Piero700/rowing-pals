// Which of the table's columns the coach has hidden, kept on this computer.
import { ROSTER_COLUMNS, type RosterColumn } from "./rosterTable";

const KEY = "rp.coach.rosterHidden";

export function readHidden(): Set<RosterColumn> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return new Set(Array.isArray(parsed) ? ROSTER_COLUMNS.filter((c) => c !== "name" && parsed.includes(c)) : []);
  } catch {
    return new Set();
  }
}

/** Storage that throws (private mode, or full) only means the choice isn't remembered. */
export function saveHidden(hidden: ReadonlySet<RosterColumn>): void {
  try {
    localStorage.setItem(KEY, JSON.stringify([...hidden]));
  } catch {
    /* The table still changes; the next visit starts with every column. */
  }
}
