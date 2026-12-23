import { dayDate, isoDay } from "./dates";

const LIMIT_DAYS = 730;
const daysBefore = (day: Date, count: number) => new Date(day.getFullYear(), day.getMonth(), day.getDate() - count);
export const earliestStreakDay = (today = new Date()): string => isoDay(daysBefore(today, LIMIT_DAYS + 1));

/** Days trained in a row, on the local calendar. Two rest days a week (from Monday) don't break it, and today doesn't until it is over. */
export function streakDays(activeDays: ReadonlySet<string>, today = new Date()): number {
  let back = activeDays.has(isoDay(today)) ? 0 : 1;
  let count = 0;
  const restsByWeek = new Map<string, number>();
  for (; back <= LIMIT_DAYS; back += 1) {
    const day = daysBefore(today, back);
    if (activeDays.has(isoDay(day))) {
      count += 1;
      continue;
    }
    const week = isoDay(daysBefore(day, (day.getDay() + 6) % 7));
    const rests = restsByWeek.get(week) ?? 0;
    if (rests >= 2) break;
    restsByWeek.set(week, rests + 1);
  }
  return count;
}

/** Whether a streak might go on before `since`, the first day looked at: it was still running in that week. */
export function reachesBack(activeDays: ReadonlySet<string>, since: string, today = new Date()): boolean {
  const unknown = new Set(activeDays);
  const first = dayDate(since);
  // If a day just before made the streak longer, the days looked at didn't end it.
  for (let back = 1; back <= 7; back += 1) unknown.add(isoDay(daysBefore(first, back)));
  return streakDays(unknown, today) > streakDays(activeDays, today);
}
