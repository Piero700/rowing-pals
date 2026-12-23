import { addsUp, type MonitorRow } from "./monitorRow";

/* A port of the "Joining monitor screens" part of the iPhone's NotepadRules.swift. */

export type Joined = {
  /** Every row, in order, each kept once. */
  rows: MonitorRow[];
  /** The rows (counting from 1) that were on both screens; null when they didn't overlap. */
  overlap: [number, number] | null;
};

/** Adds one screen's rows to those read so far: by number when every row has one, else by the longest overlap. */
export function join(previous: MonitorRow[], screen: MonitorRow[]): Joined {
  const incoming = screen.filter((r) => !r.isSummary);
  if (previous.length === 0) return { rows: incoming, overlap: null };
  if (incoming.length > 0) {
    const byNumber = joinedByNumber(previous, incoming);
    if (byNumber) return byNumber;
  }
  const k = overlapLength(previous, incoming);
  const start = previous.length - k;
  const rows = [
    ...previous.slice(0, start),
    ...incoming.slice(0, k).map((row, i) => better(previous[start + i], row)),
    ...incoming.slice(k),
  ];
  return { rows, overlap: k > 0 ? [start + 1, previous.length] : null };
}

export const stitch = (screens: MonitorRow[][]) => screens.reduce<MonitorRow[]>((rows, screen) => join(rows, screen).rows, []);

function joinedByNumber(previous: MonitorRow[], incoming: MonitorRow[]): Joined | null {
  if ([...previous, ...incoming].some((r) => r.number == null)) return null;
  const rows = new Map<number, MonitorRow>();
  for (const row of previous) if (!rows.has(row.number!)) rows.set(row.number!, row);
  const old = new Set(rows.keys());
  for (const row of incoming) {
    const seen = rows.get(row.number!);
    rows.set(row.number!, seen ? better(seen, row) : row);
  }
  const numbers = [...rows.keys()].sort((a, b) => a - b);
  const added = new Set(incoming.map((r) => r.number!));
  const shared = numbers.flatMap((n, i) => (old.has(n) && added.has(n) ? [i + 1] : []));
  return { rows: numbers.map((n) => rows.get(n)!), overlap: shared.length ? [shared[0], shared[shared.length - 1]] : null };
}

/** How many rows at the end of `previous` are the rows at the start of `incoming`. */
export function overlapLength(previous: MonitorRow[], incoming: MonitorRow[]): number {
  for (let k = Math.min(previous.length, incoming.length); k >= 1; k--) {
    const pairs = previous.slice(previous.length - k).map((row, i) => [row, incoming[i]] as const);
    const allClose = pairs.every(([a, b]) => {
      const { matching, differing } = agreement(a, b);
      return differing <= 1 && matching >= 2;
    });
    if (allClose && pairs.some(([a, b]) => isSameReading(a, b))) return k;
  }
  return 0;
}

function agreement(a: MonitorRow, b: MonitorRow): { matching: number; differing: number } {
  let matching = 0;
  let differing = 0;
  for (const key of ["timeMs", "distanceM", "splitMs", "rate"] as const) {
    if (a[key] == null || b[key] == null) continue;
    if (a[key] === b[key]) matching += 1;
    else differing += 1;
  }
  return { matching, differing };
}

function isSameReading(a: MonitorRow, b: MonitorRow): boolean {
  const { matching, differing } = agreement(a, b);
  return differing === 0 && matching >= 3;
}

/** Of a row seen on two screens, the one whose numbers add up, with anything missing taken from the other. */
function better(first: MonitorRow, second: MonitorRow): MonitorRow {
  const secondIsWhole = second.timeMs != null && second.distanceM != null && second.splitMs != null;
  const secondWins = (addsUp(second) && !addsUp(first)) || (first.doesntAddUp && !second.doesntAddUp && secondIsWhole);
  const [kept, other] = secondWins ? [second, first] : [first, second];
  return {
    ...kept,
    timeMs: kept.timeMs ?? other.timeMs,
    distanceM: kept.distanceM ?? other.distanceM,
    splitMs: kept.splitMs ?? other.splitMs,
    rate: kept.rate ?? other.rate,
    number: kept.number ?? other.number,
  };
}
