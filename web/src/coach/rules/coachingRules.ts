// The two pieces of Core/Services/CoachingRules.swift that CalendarRulesTests also covers:
// the pro-rata weekly target (decision 43) and practices added to workout attendance (decision 62).

import type { AttendanceMark, WorkoutAttendance } from "./calendarTypes";
import { markAttended, markCounted } from "./calendarTypes";
import { type WeekStart, weekStart } from "./calendarRules";

/** One seventh of the weekly target for each day of the week that has ended; nothing on its first day. */
export function proRataTargetM(weeklyTargetM: number, asOf: Date, startsOn: WeekStart): number {
  if (weeklyTargetM <= 0) return 0;
  const start = weekStart(asOf, startsOn);
  const today = new Date(asOf.getFullYear(), asOf.getMonth(), asOf.getDate());
  // Local calendar days between, immune to a 23- or 25-hour day.
  const between = Math.round((Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) -
    Date.UTC(start.getFullYear(), start.getMonth(), start.getDate())) / 86_400_000);
  const completedDays = Math.min(7, Math.max(0, between));
  return Math.trunc((weeklyTargetM * completedDays) / 7);
}

/** Each register mark counts as one more set, Present and Late as attended; Excused is left out (decision 39). */
export function addingPractices(
  marks: Pick<AttendanceMark, "userId" | "mark">[],
  attendance: Record<string, WorkoutAttendance>,
): Record<string, WorkoutAttendance> {
  const result: Record<string, WorkoutAttendance> = {};
  for (const [id, a] of Object.entries(attendance)) result[id] = { ...a };
  for (const m of marks) {
    if (!markCounted(m.mark)) continue;
    const entry = (result[m.userId] ??= { attended: 0, set: 0 });
    entry.set += 1;
    if (markAttended(m.mark)) entry.attended += 1;
  }
  return result;
}
