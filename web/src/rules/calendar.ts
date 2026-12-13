import { addDays, canCheckIn, dayLabel, dayText, time, weekStart } from "../coach/rules/calendarRules";
import type { WeekStart } from "../coach/rules/calendarRules";

// The rules below live in coach/rules/calendarRules.ts (ported from CalendarRules.swift); /go keeps its imports here.
export type { WeekStart };
export { canCheckIn, weekStart };
export const timeText = time;
export const dayHeading = dayLabel;

/** This week or next, as local midnights; `to` is exclusive. */
export function weekRange(which: "this" | "next", today: Date, startsOn: WeekStart): { from: Date; to: Date } {
  const thisWeek = weekStart(today, startsOn);
  const from = which === "this" ? thisWeek : addDays(thisWeek, 7);
  return { from, to: addDays(from, 7) };
}

/** Groups by local calendar day ("YYYY-MM-DD"), in order of first appearance. */
export function groupByLocalDay<T>(items: T[], start: (t: T) => Date): { day: string; items: T[] }[] {
  const groups: { day: string; items: T[] }[] = [];
  for (const item of items) {
    const day = dayText(start(item));
    const last = groups.find((g) => g.day === day);
    if (last) last.items.push(item);
    else groups.push({ day, items: [item] });
  }
  return groups;
}
