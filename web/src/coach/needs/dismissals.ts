// ✓ on a Needs you line clears it for today on this browser; it comes back tomorrow if its reason is still true.
// Stored as one record: the local calendar day and the keys cleared that day, in the order they were cleared.
import { dayText } from "../rules/calendarRules";

const STORAGE_KEY = "rowingpals.coach.needsYouDone";

interface Stored {
  day: string;
  keys: string[];
}

function read(): Stored | null {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    const p = parsed as Partial<Stored> | null;
    if (p && typeof p.day === "string" && Array.isArray(p.keys)) return { day: p.day, keys: p.keys.filter((k): k is string => typeof k === "string") };
  } catch {
    // Nothing stored, or not readable: nothing is cleared.
  }
  return null;
}

function write(value: Stored): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  } catch {
    // Storage full or blocked: the ✓ lasts until the page closes, no longer.
  }
}

/** The keys cleared on `today` (the browser's local day), oldest first. Yesterday's are gone. */
export function dismissedKeys(today: Date): string[] {
  const stored = read();
  return stored && stored.day === dayText(today) ? stored.keys : [];
}

export const dismissedToday = (key: string, today: Date): boolean => dismissedKeys(today).includes(key);

export function dismiss(key: string, today: Date): void {
  const keys = dismissedKeys(today);
  if (!keys.includes(key)) write({ day: dayText(today), keys: [...keys, key] });
}

/** Brings a cleared line back. */
export function undo(key: string): void {
  const stored = read();
  if (stored) write({ day: stored.day, keys: stored.keys.filter((k) => k !== key) });
}
