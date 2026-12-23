import { digitsFrom, entryFrom, entryFromMilliseconds, millisecondsFromEntry, textFromEntry } from "@web/rules/durationEntry";
import { grouped, splitOf } from "@/lib/format";

export type SavedBest = { id: string; distance_m: number; time_ms: number; set_on: string; user_id: string; entered_by?: string | null };
/** One best being typed. 2k and 5k have a fixed distance; the others say theirs. */
export type BestRow = { key: string; kind: "distance" | "time"; fixedM: number | null; metresText: string; timeText: string; coach: { distanceM: number; timeMs: number } | null };

let made = 0;
export function newRow(kind: BestRow["kind"], values: Partial<BestRow> = {}): BestRow {
  made += 1;
  return { key: `best-${made}`, kind, fixedM: null, metresText: "", timeText: "", coach: null, ...values };
}

export function rowsFrom(bests: readonly SavedBest[]): BestRow[] {
  const values = (best: SavedBest | undefined): Partial<BestRow> =>
    best ? { timeText: textFromEntry(entryFromMilliseconds(best.time_ms)), coach: best.entered_by ? { distanceM: best.distance_m, timeMs: best.time_ms } : null } : {};
  const fixed = [2000, 5000].map((fixedM) => newRow("distance", { fixedM, ...values(bests.find((b) => b.distance_m === fixedM)) }));
  const others = bests.filter((b) => b.distance_m !== 2000 && b.distance_m !== 5000);
  return [...fixed, ...others.map((b) => newRow("distance", { metresText: String(b.distance_m), ...values(b) }))];
}

const distanceOf = (row: BestRow): number | null => row.fixedM ?? (row.metresText ? Number(row.metresText) : null);
const timeOf = (row: BestRow): number | null => millisecondsFromEntry(entryFrom(row.timeText, row.kind === "distance"));

/** The best, once it is a real one: 100 m to 100 km, 10 s to 10 h, and a split between 1:00 and 5:00. */
export function parsed(row: BestRow): { distanceM: number; timeMs: number } | null {
  const distanceM = distanceOf(row);
  const timeMs = timeOf(row);
  if (distanceM === null || timeMs === null || distanceM < 100 || distanceM > 100_000 || timeMs < 10_000 || timeMs > 36_000_000) return null;
  const split = splitOf(timeMs, distanceM);
  return split >= 60_000 && split <= 300_000 ? { distanceM, timeMs } : null;
}

const hasTime = (row: BestRow) => digitsFrom(row.timeText) !== "";
const hasMetres = (row: BestRow) => row.fixedM !== null || row.metresText !== "";
const isIncomplete = (row: BestRow) => row.fixedM === null && hasTime(row) !== hasMetres(row);
export const isInvalid = (row: BestRow) => hasTime(row) && hasMetres(row) && parsed(row) === null;
export const blocksSaving = (row: BestRow) => isIncomplete(row) || isInvalid(row);

export function missingHint(row: BestRow): string | null {
  if (!isIncomplete(row)) return null;
  if (row.kind === "distance") return hasTime(row) ? "Add the distance too." : "Add the time too.";
  return hasTime(row) ? "Add the metres covered too." : "Add how long it lasted too.";
}

export function titleOf(row: BestRow): string {
  if (row.fixedM !== null) return `${row.fixedM / 1000}k`;
  if (row.kind === "distance") return row.metresText ? `${grouped(Number(row.metresText))}m` : "Distance";
  const ms = timeOf(row);
  if (ms === null) return "Time";
  return ms % 60_000 === 0 ? `${ms / 60_000} min` : textFromEntry(entryFromMilliseconds(ms));
}

export function isStillCoachs(row: BestRow): boolean {
  const value = parsed(row);
  return value !== null && row.coach !== null && value.distanceM === row.coach.distanceM && value.timeMs === row.coach.timeMs;
}
