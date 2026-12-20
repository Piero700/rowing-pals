// Port of Features/Calendar/EventEditorViewModel.swift: the fields, defaults, validation and the draft it saves.
import { dayText, parseDay } from "../rules/calendarRules";
import type { CalendarEvent, EventDraft, Squad } from "./calendarTypes";
import { startOfDay } from "../rules/dates";
import { parsePounds, poundsInput } from "../races/raceModel";

export type EventKind = "race" | "event";

/** EventKind.label. */
export const EVENT_KIND_LABELS: Record<EventKind, string> = { race: "Race", event: "Other event" };

export interface EventState {
  kind: EventKind;
  name: string;
  place: string;
  note: string;
  /** Local midnights. */
  firstDay: Date;
  lastDay: Date;
  isOneDay: boolean;
  asksAvailability: boolean;
  squadIds: string[];
  /** A race's entries close day (decision 137); null for none. */
  entriesCloseOn: Date | null;
  /** A race's fee per seat as typed, in pounds ("12", "12.50"); "" for none. */
  entryFee: string;
}

/** What a race's entries close and fee per seat are when read: the race's columns, or null before the migration. */
export interface RaceMeta {
  entriesCloseOn: string | null;
  entryFeePence: number | null;
}


/** A new race or event on `day`: one day, the whole club, asking who can come. */
export function newEventState(day: Date, kind: EventKind = "race"): EventState {
  const first = startOfDay(day);
  return { kind, name: "", place: "", note: "", firstDay: first, lastDay: first, isOneDay: true, asksAvailability: true, squadIds: [], entriesCloseOn: null, entryFee: "" };
}

/** An existing race or event as the editor shows it. */
export function stateFromEvent(e: CalendarEvent, meta: RaceMeta | null = null): EventState {
  const first = parseDay(e.firstDay) ?? startOfDay(new Date());
  return {
    kind: e.kind, name: e.name, place: e.place ?? "", note: e.note ?? "", firstDay: first, lastDay: parseDay(e.lastDay) ?? first,
    isOneDay: e.firstDay === e.lastDay, asksAvailability: e.asksAvailability, squadIds: [...e.squadIds],
    entriesCloseOn: meta?.entriesCloseOn ? parseDay(meta.entriesCloseOn) : null,
    entryFee: meta?.entryFeePence == null ? "" : poundsInput(meta.entryFeePence),
  };
}

/** The last day a save sends: the first day for a one-day event. */
export const lastDayOf = (s: EventState): Date => (s.isOneDay ? s.firstDay : s.lastDay);

/** The one thing stopping a save, or null. */
export function problem(s: EventState): string | null {
  if (s.name.trim() === "") return "Give it a name.";
  if (!s.isOneDay && startOfDay(s.lastDay).getTime() < startOfDay(s.firstDay).getTime()) return "The last day can’t be before the first.";
  if (s.kind === "race" && parsePounds(s.entryFee) === undefined) return "Enter the fee per seat in pounds, like 12 or 12.50.";
  return null;
}

/** "More than one day" turned on starts the last day on the first. */
export function withMoreThanOneDay(s: EventState, isLonger: boolean): EventState {
  return { ...s, isOneDay: !isLonger, lastDay: isLonger ? s.firstDay : s.lastDay };
}

export function toggleSquad(s: EventState, id: string): EventState {
  return { ...s, squadIds: s.squadIds.includes(id) ? s.squadIds.filter((x) => x !== id) : [...s.squadIds, id] };
}

/** How many rowers are told: the whole club, or the members of the picked squads counted once. */
export function audienceCount(s: EventState, squads: Squad[], rowingMemberCount: number): number {
  if (s.squadIds.length === 0) return rowingMemberCount;
  const members = new Set<string>();
  for (const squad of squads) if (s.squadIds.includes(squad.id)) for (const id of squad.memberIds) members.add(id);
  return members.size;
}

export const titleFor = (isNew: boolean, kind: EventKind): string => (isNew ? "New race or event" : kind === "race" ? "Edit race" : "Edit event");

export function toDraft(s: EventState): EventDraft {
  return {
    kind: s.kind, name: s.name, firstDay: s.firstDay, lastDay: lastDayOf(s), place: s.place, note: s.note,
    asksAvailability: s.asksAvailability, squadIds: s.squadIds,
  };
}

/** A race's entries close and fee per seat as `set_race_entries_meta` takes them. */
export function raceMetaOf(s: EventState): RaceMeta {
  const pence = parsePounds(s.entryFee);
  return { entriesCloseOn: s.entriesCloseOn ? dayText(s.entriesCloseOn) : null, entryFeePence: pence ?? null };
}

/** Whether a save should write the race's entries close and fee per seat: a race whose two values differ from `loaded`. */
export const raceMetaChanged = (s: EventState, loaded: RaceMeta | null): boolean => {
  if (s.kind !== "race") return false;
  const now = raceMetaOf(s);
  return now.entriesCloseOn !== (loaded?.entriesCloseOn ?? null) || now.entryFeePence !== (loaded?.entryFeePence ?? null);
};

/** Compares edits with what was loaded. */
export const snapshot = (s: EventState): string =>
  JSON.stringify({
    ...s, firstDay: dayText(s.firstDay), lastDay: dayText(lastDayOf(s)), squadIds: [...s.squadIds].sort(),
    entriesCloseOn: s.entriesCloseOn ? dayText(s.entriesCloseOn) : null, entryFee: s.entryFee.trim(),
  });
