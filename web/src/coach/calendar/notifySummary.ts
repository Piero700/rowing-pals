// The line above Save, Post or a cancel question that says who gets told. Copy is fixed; counts come from
// the editor's own audience figures.

import { addDays, dayLabel, shortDay } from "../rules/calendarRules";
import { countText } from "../shared/display";

const NO_ONE = "No one is notified";

/** Every week from `first` to `until`, both included; `[first]` when `until` is before it. Local calendar days, so a
 * clock change never moves a practice to another weekday. */
export function seriesDates(first: Date, until: Date): Date[] {
  const start = new Date(first.getFullYear(), first.getMonth(), first.getDate());
  const end = new Date(until.getFullYear(), until.getMonth(), until.getDate());
  const dates = [start];
  for (let d = addDays(start, 7); d.getTime() <= end.getTime(); d = addDays(d, 7)) dates.push(d);
  return dates;
}

/** Who a new session is for. It sends no alert (decision 131), which isn't said here: the site can be live before the
 * database stops sending them. */
export function practiceNotifySummary(p: {
  rowers: number; squadNames: string[]; day: Date; start: string; repeats: boolean; repeatUntil: Date | null;
}): string {
  if (p.rowers === 0) return NO_ONE;
  const who = p.squadNames.length === 0 ? "whole club" : p.squadNames.join(", ");
  const parts = [`For ${countText(p.rowers, "rower")} (${who})`, `${dayLabel(p.day)} ${p.start}`];
  if (p.repeats && p.repeatUntil) {
    const weekday = new Intl.DateTimeFormat("en-GB", { weekday: "long" }).format(p.day);
    const practices = seriesDates(p.day, p.repeatUntil).length;
    parts.push(`every ${weekday} until ${shortDay(p.repeatUntil)} (${countText(practices, "session")})`);
  }
  return parts.join(" · ");
}

/** A new race or event: everyone it's for hears, whether or not they're asked. */
export function eventNotifySummary(e: { rowers: number; squadNames: string[]; day: string }): string {
  if (e.rowers === 0) return NO_ONE;
  const who = e.squadNames.length === 0 ? "whole club" : e.squadNames.join(", ");
  return `Notifies ${countText(e.rowers, "rower")} (${who}) · ${e.day}`;
}

export function changeNotifySummary(c: { action: "change" | "cancel"; practices: number; rowers: number; remind: boolean }): string {
  const verb = c.action === "change" ? "Changes" : "Cancels";
  const tail = c.remind && c.rowers > 0 ? `notifies ${countText(c.rowers, "rower")}` : "no one is notified";
  return `${verb} ${countText(c.practices, "session")} · ${tail}`;
}

/** Who an announcement is for and whether it alerts them: "Notifies 12 rowers (Novices) now". */
export function announcementNotifySummary(a: { alert: boolean; rowers: number; squadNames: string[] }): string {
  if (a.rowers === 0) return NO_ONE;
  const who = `${countText(a.rowers, "rower")} (${a.squadNames.length === 0 ? "whole club" : a.squadNames.join(", ")})`;
  return a.alert ? `Notifies ${who} now` : `For ${who} · no one is notified`;
}
