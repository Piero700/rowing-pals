// Port of Features/Feed/FeedRep.swift and PostDetailViewModel.postedLabel: an interval piece's reps as the post shows
// them (time, metres, split and rate), only when every rep is there, and the line saying when the post went up.

export interface FeedRep {
  number: number;
  timeMs: number;
  distanceM: number;
  splitMs: number;
  rate: number | null;
}

/** Swift's `.rounded()`: halves go away from zero. */
const roundHalfAway = (x: number) => Math.sign(x) * Math.round(Math.abs(x));

/**
 * The reps of a piece, or none. A rep with no time or metres means not every rep is there, so no table. When the piece's
 * own totals are given, the reps must add up to them, and a piece read twice (a second screen's reps repeated) is cut
 * back to the planned count.
 */
export function makeReps(
  isInterval: boolean | null | undefined, timesMs: readonly number[] | null | undefined,
  distancesM: readonly number[] | null | undefined, rates: readonly number[] | null | undefined,
  pieceDistanceM?: number | null, pieceTimeMs?: number | null,
): FeedRep[] {
  if (isInterval !== true || !timesMs || !distancesM) return [];
  const hasPiece = pieceDistanceM != null || pieceTimeMs != null;
  if ((timesMs.some((t) => t <= 0) || distancesM.some((d) => d <= 0) || timesMs.length !== distancesM.length) && hasPiece) return [];
  const all: FeedRep[] = [];
  timesMs.forEach((time, index) => {
    const metres = distancesM[index];
    if (metres === undefined || !(time > 0) || !(metres > 0)) return;
    const rate = rates?.[index];
    all.push({
      number: index + 1, timeMs: time, distanceM: metres, splitMs: roundHalfAway((time * 500) / metres),
      rate: rate !== undefined && rate > 0 ? rate : null,
    });
  });
  if (!hasPiece) return all;
  let shown = all;
  const plan = pieceDistanceM != null ? repPlan(all, pieceDistanceM) : null;
  if (plan && all.length > plan.count) {
    const seen = new Set<string>();
    const kept = all.filter((r) => r.distanceM === plan.repDistanceM).filter((r) => {
      const key = `${r.distanceM},${r.timeMs}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    shown = kept.slice(0, plan.count).map((r, i) => ({ ...r, number: i + 1 }));
  }
  return isComplete(shown, pieceDistanceM ?? null, pieceTimeMs ?? null) ? shown : [];
}

/** Whether the reps are the whole piece: their metres are its distance, or their times are its time (within a tenth
 *  of a second each). */
export function isComplete(reps: readonly FeedRep[], pieceDistanceM: number | null, pieceTimeMs: number | null): boolean {
  if (reps.length === 0) return false;
  const metres = reps.reduce((a, r) => a + r.distanceM, 0);
  const time = reps.reduce((a, r) => a + r.timeMs, 0);
  if (pieceDistanceM !== null && pieceDistanceM > 0 && metres === pieceDistanceM) return true;
  if (pieceTimeMs !== null && pieceTimeMs > 0 && Math.abs(time - pieceTimeMs) <= 100 * reps.length) return true;
  return false;
}

/** The rep distance most reps share, and how many of them make the piece; null without a clear majority. */
export function repPlan(reps: readonly FeedRep[], pieceDistanceM: number): { repDistanceM: number; count: number } | null {
  const counts = new Map<number, number>();
  for (const r of reps) counts.set(r.distanceM, (counts.get(r.distanceM) ?? 0) + 1);
  let top: [number, number] | null = null;
  for (const entry of counts) {
    // The most shared distance; the shorter one on a tie.
    if (top === null || entry[1] > top[1] || (entry[1] === top[1] && entry[0] < top[0])) top = entry;
  }
  if (top === null) return null;
  const [distance, shared] = top;
  if (!(shared * 2 > reps.length) || distance <= 0 || pieceDistanceM % distance !== 0) return null;
  const count = pieceDistanceM / distance;
  return count > 1 ? { repDistanceM: distance, count } : null;
}

/** The lowest split, the earliest on a tie. */
export function fastest(reps: readonly FeedRep[]): FeedRep | null {
  return reps.reduce<FeedRep | null>((best, rep) => (best === null || rep.splitMs < best.splitMs ? rep : best), null);
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Posted Thu 3 Dec 2026 at 18:42", in the browser's own zone. */
export function postedLabel(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `Posted ${DAYS[date.getDay()]} ${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()} at ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** "just now", "5 min", "3h", "yesterday", "4d", "2w" (Date.postedAgoLabel). */
export function postedAgoLabel(date: Date, now: Date = new Date()): string {
  const seconds = Math.trunc((now.getTime() - date.getTime()) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.trunc(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.trunc(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.trunc(hours / 24);
  if (days === 1) return "yesterday";
  if (days < 7) return `${days}d`;
  return `${Math.trunc(days / 7)}w`;
}

/** "1st", "2nd", "3rd", "11th". */
export function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th"}`;
}

/** "2:05.4": a split with its tenth always (WorkoutRules.splitTenthsText). */
export function splitTenthsText(ms: number): string {
  const tenths = roundHalfAway(ms / 100);
  return `${Math.trunc(tenths / 600)}:${String(Math.trunc((tenths % 600) / 10)).padStart(2, "0")}.${tenths % 10}`;
}
