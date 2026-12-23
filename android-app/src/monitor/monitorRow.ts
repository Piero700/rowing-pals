/** One row of a monitor's results table (the iPhone's `MonitorRow`): the summary row under the header, or one interval below it. */
export type MonitorRow = {
  timeMs: number | null;
  distanceM: number | null;
  splitMs: number | null;
  rate: number | null;
  /** The row's number, when the monitor prints one to the left of the time. */
  number: number | null;
  /** The total row directly under the header, not an interval. */
  isSummary: boolean;
  /** The time, metres and split can't all be right, even allowing for running totals: one was misread. */
  doesntAddUp: boolean;
};

export function monitorRow(row: Partial<MonitorRow>): MonitorRow {
  return { timeMs: null, distanceM: null, splitMs: null, rate: null, number: null, isSummary: false, doesntAddUp: false, ...row };
}

/**
 * Whether split × metres ÷ 500 comes to the time, as the monitor's own sums do. It cuts the split to the
 * tenth, so the time may run up to 0.1 s per 500 m over, plus its own tenth.
 */
export function addsUp(row: Pick<MonitorRow, "timeMs" | "distanceM" | "splitMs">): boolean {
  const { timeMs, distanceM, splitMs } = row;
  if (timeMs == null || distanceM == null || splitMs == null || distanceM <= 0) return false;
  const predicted = Math.trunc((splitMs * distanceM) / 500);
  return timeMs >= predicted - 100 && timeMs <= predicted + Math.trunc((100 * distanceM) / 500) + 100;
}
