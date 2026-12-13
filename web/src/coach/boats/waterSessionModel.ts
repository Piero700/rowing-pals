// The water session form's rules (WaterSessionViewModel): defaults, the start and end, what counts as a change, the
// send button's words, and the example alert.
import { dayText, defaultEnd, earliestEnd, latestEnd, time as clock, weekdayShort } from "../rules/calendarRules";
import type { WaterSession } from "../rules/calendarTypes";
import { atTime, hhmm } from "../calendar/practiceEditorModel";
import type { SessionBoat, SessionDraft } from "./boatService";
import type { SavedBoatRecord } from "./boatService";

export const NO_TITLE = "Give the session a title first.";

export interface SessionForm {
  title: string;
  meetAt: string;
  plan: string;
  /** A local midnight. */
  day: Date;
  /** "HH:mm". */
  start: string;
  end: string;
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** A new session on `day` (today by default): 07:00, ending two hours later; from a race, 08:00. */
export function newForm(day: Date, startsAtHour = 7): SessionForm {
  const first = startOfDay(day);
  const start = atTime(first, `${String(startsAtHour).padStart(2, "0")}:00`);
  return { title: "", meetAt: "", plan: "", day: first, start: hhmm(start), end: hhmm(defaultEnd(start)) };
}

/** Planned from a practice: its day, title, place and times (it ends when the practice does). */
export function formFromPractice(p: { startsAt: Date; endsAt: Date; title: string | null; place: string | null }): SessionForm {
  const form = newForm(p.startsAt);
  return {
    ...form,
    title: p.title ?? "",
    meetAt: p.place ?? "",
    start: hhmm(p.startsAt),
    end: p.endsAt > p.startsAt ? hhmm(p.endsAt) : hhmm(defaultEnd(p.startsAt)),
  };
}

/** Crewing a race: the event's first day at 08:00, its name and place. */
export function formFromEvent(e: { name: string; place: string | null }, firstDay: Date): SessionForm {
  return { ...newForm(firstDay, 8), title: e.name, meetAt: e.place ?? "" };
}

export function formFromSession(s: WaterSession): SessionForm {
  return {
    title: s.title, meetAt: s.meetAt ?? "", plan: s.plan ?? "", day: startOfDay(s.startsAt), start: hhmm(s.startsAt), end: hhmm(s.endsAt),
  };
}

/** Picking a start moves the end to two hours later, as for a practice. */
export function withStart(form: SessionForm, start: string): SessionForm {
  if (start === form.start) return form;
  return { ...form, start, end: hhmm(defaultEnd(atTime(form.day, start))) };
}

export const startsAt = (f: SessionForm): Date => atTime(f.day, f.start);
/** The end on the chosen day; at least a minute after the start. */
export function endsAt(f: SessionForm): Date {
  const end = atTime(f.day, f.end);
  const earliest = earliestEnd(startsAt(f));
  return end.getTime() < earliest.getTime() ? earliest : end;
}

/** The Ends field's range: from a minute after the start to 23:59 that day. */
export function endRange(f: SessionForm): { min: string; max: string } {
  const earliest = earliestEnd(startsAt(f));
  const latest = latestEnd(startsAt(f));
  return { min: hhmm(earliest), max: hhmm(latest.getTime() < earliest.getTime() ? earliest : latest) };
}

export const hasTitle = (f: SessionForm): boolean => f.title.trim() !== "";

/** What is compared with what was saved. */
export const detailsOf = (f: SessionForm): string =>
  JSON.stringify([f.title, f.meetAt, f.plan, dayText(f.day), startsAt(f).toISOString(), endsAt(f).toISOString()]);

export function toDraft(f: SessionForm, practiceId: string | null, eventId: string | null): SessionDraft {
  return { title: f.title, startsAt: startsAt(f), endsAt: endsAt(f), meetAt: f.meetAt, plan: f.plan, practiceId, eventId };
}

/** Rowers in boats not sent yet: who Send tells. */
export function unsentRowers(boats: readonly SessionBoat[]): number {
  return new Set(boats.filter((b) => b.sentAt === null).flatMap((b) => b.seats.map((s) => s.userId))).size;
}

/** "Send to 9 rowers", "All boats sent", or "Send" with nothing to send. */
export function sendTitle(boats: readonly SessionBoat[]): string {
  const count = unsentRowers(boats);
  if (count === 0) return boats.some((b) => b.sentAt !== null) ? "All boats sent" : "Send";
  return `Send to ${count} rower${count === 1 ? "" : "s"}`;
}

/** “Sat 07:00 · you’re at stroke in M1 four”, as the rower is told. */
export function exampleAlert(f: SessionForm, boats: readonly SessionBoat[]): string {
  const weekday = weekdayShort(startsAt(f));
  const name = boats[0]?.name ?? "M1 four";
  return `“${weekday.charAt(0)}${weekday.slice(1).toLowerCase()} ${clock(startsAt(f))} · you’re at stroke in ${name}”`;
}

/** The saved boats not in this session yet: Add a boat offers only these. */
export function addableSavedBoats(saved: readonly SavedBoatRecord[], boats: readonly SessionBoat[]): SavedBoatRecord[] {
  const added = new Set(boats.flatMap((b) => (b.savedBoatId ? [b.savedBoatId] : [])));
  return saved.filter((s) => !added.has(s.id));
}

/** Who's in which boat already, for Add a boat. */
export function seatedIn(boats: readonly SessionBoat[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const boat of boats) for (const seat of boat.seats) out.set(seat.userId, boat.name);
  return out;
}
