// The water session form's rules (WaterSessionViewModel): defaults, the start and end, what counts as a change, the
// send button's words, and the example alert.
import { dayText, defaultEnd, earliestEnd, latestEnd, time as clock, weekdayShort } from "../rules/calendarRules";
import type { WaterSession } from "../rules/calendarTypes";
import { atTime, hhmm } from "../calendar/practiceEditorModel";
import type { SessionBoat, SessionDraft } from "./boatService";
import type { SavedBoatRecord } from "./boatService";
import { startOfDay } from "../rules/dates";

import type { SeatMark } from "./drawing/RaceBoat";

export const NO_TITLE = "Give the outing a title first.";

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

/** "Publish 2 crews to 9 rowers", "All boats published", or "Publish" with nothing to publish. */
export function sendTitle(boats: readonly SessionBoat[]): string {
  const rowers = unsentRowers(boats);
  if (rowers === 0) return boats.some((b) => b.sentAt !== null) ? "All boats published" : "Publish";
  const crews = boats.filter((b) => b.sentAt === null && b.seats.length > 0).length;
  return `Publish ${crews} crew${crews === 1 ? "" : "s"} to ${rowers} rower${rowers === 1 ? "" : "s"}`;
}

/** Where a boat stands with its crew (decision 130). */
export type PublishState = "published" | "changed" | "not";
export const PUBLISH_LABELS: Record<PublishState, string> = { published: "Published", changed: "Changed since published", not: "Not published" };
export const publishState = (b: Pick<SessionBoat, "sentAt" | "lastSentAt">): PublishState =>
  b.sentAt !== null ? "published" : b.lastSentAt !== null ? "changed" : "not";

/** Seats whose rower hasn't said they can come, or says they can't; empty with no answers to check. */
export function seatMarks(
  seats: readonly { seat: number; userId: string }[], available: ReadonlySet<string> | null, cant: Pick<ReadonlySet<string>, "has">,
): Map<number, SeatMark> {
  const out = new Map<number, SeatMark>();
  if (available === null) return out;
  for (const s of seats) {
    if (cant.has(s.userId)) out.set(s.seat, "cant");
    else if (!available.has(s.userId)) out.set(s.seat, "none");
  }
  return out;
}

/** “Sat 07:00 · you’re at stroke in M1 four”, as the rower is told. */
export function exampleAlert(f: SessionForm, boats: readonly SessionBoat[]): string {
  const weekday = weekdayShort(startsAt(f));
  const name = boats[0]?.name ?? "M1 four";
  return `“${weekday.charAt(0)}${weekday.slice(1).toLowerCase()} ${clock(startsAt(f))} · you’re at stroke in ${name}”`;
}

/** The saved crews not in this session yet: only these are offered. */
export function addableSavedBoats(saved: readonly SavedBoatRecord[], boats: readonly SessionBoat[]): SavedBoatRecord[] {
  const added = new Set(boats.flatMap((b) => (b.savedBoatId ? [b.savedBoatId] : [])));
  return saved.filter((s) => !added.has(s.id));
}

/** Who's in which boat already. */
export function seatedIn(boats: readonly SessionBoat[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const boat of boats) for (const seat of boat.seats) out.set(seat.userId, boat.name);
  return out;
}
