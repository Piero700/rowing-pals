/** Challenges and erg events worked out from their rows (port of Core/Services/ChallengeRules.swift, decision 91), free
 * of the network: whether one is on, how long is left, each kind's standings, and the editor's checks. */
import { dayText, parseDay } from "./calendarRules";

export type ChallengeKind = "target" | "club_total" | "squads";
export const challengeKinds: readonly ChallengeKind[] = ["target", "club_total", "squads"];

const LABELS: Record<ChallengeKind, string> = { target: "Personal target", club_total: "Club total", squads: "Squad vs squad" };
const EXPLANATIONS: Record<ChallengeKind, string> = {
  target: "Every rower aims for the same metres by the end.",
  club_total: "The club rows towards one total together.",
  squads: "Squads race each other on metres per rower.",
};
export const kindLabel = (kind: ChallengeKind): string => LABELS[kind];
export const kindExplanation = (kind: ChallengeKind): string => EXPLANATIONS[kind];

export interface Challenge {
  id: string;
  clubId: string;
  kind: ChallengeKind;
  title: string;
  targetM: number | null;
  squadIds: string[];
  /** "yyyy-MM-dd", the club's own calendar days, both counted. */
  startsOn: string;
  endsOn: string;
}

export interface ChallengeStanding {
  userId: string;
  displayName: string;
  metres: number;
  squadIds: string[];
}

export interface SquadLike {
  id: string;
  name: string;
  memberIds: readonly string[];
}

export type Status = "upcoming" | "running" | "finished";

export interface TargetRow {
  standing: ChallengeStanding;
  /** 0 to 1, capped. */
  progress: number;
  isDone: boolean;
}

export interface SquadRow {
  id: string;
  name: string;
  members: ChallengeStanding[];
  totalM: number;
  /** What the squads are ranked on, so a bigger squad doesn't win by size. */
  perRowerM: number;
}

const byName = (a: string, b: string) => a.localeCompare(b, "en-GB", { sensitivity: "base" });
const sorted = (rows: readonly ChallengeStanding[]) => [...rows].sort((a, b) => (a.metres !== b.metres ? b.metres - a.metres : byName(a.displayName, b.displayName)));

/** "yyyy-MM-dd" for a moment, in the user's local day. */
export const day = (date: Date): string => dayText(date);

export function status(challenge: Pick<Challenge, "startsOn" | "endsOn">, today: string): Status {
  if (today < challenge.startsOn) return "upcoming";
  if (today > challenge.endsOn) return "finished";
  return "running";
}

/** Whole calendar days from one local day to another, unmoved by a clock change. */
const dayGap = (from: Date, to: Date) => Math.round((Date.UTC(to.getFullYear(), to.getMonth(), to.getDate()) - Date.UTC(from.getFullYear(), from.getMonth(), from.getDate())) / 86_400_000);

/** Days still to row, today included; 0 once it's over. Before it starts, its whole length. */
export function daysLeft(challenge: Pick<Challenge, "startsOn" | "endsOn">, now: Date): number {
  const start = parseDay(challenge.startsOn);
  const end = parseDay(challenge.endsOn);
  if (!start || !end) return 0;
  const from = dayGap(start, now) > 0 ? now : start;
  const gap = dayGap(from, end);
  return gap < 0 ? 0 : gap + 1;
}

/** The Challenges list's groups (ChallengesViewModel.items): On now, the one that ends soonest first; Coming up, the one that
 * starts soonest first; Finished, the most recent first. */
export function groups<T extends Pick<Challenge, "startsOn" | "endsOn">>(challenges: readonly T[], today: string): { onNow: T[]; comingUp: T[]; finished: T[] } {
  const by = (wanted: Status) => challenges.filter((c) => status(c, today) === wanted);
  return {
    onNow: by("running").sort((a, b) => a.endsOn.localeCompare(b.endsOn)),
    comingUp: by("upcoming").sort((a, b) => a.startsOn.localeCompare(b.startsOn)),
    finished: by("finished").sort((a, b) => b.endsOn.localeCompare(a.endsOn)),
  };
}

/** Everyone's progress towards a personal target, most metres first (ties by name). */
export function targetRows(standings: readonly ChallengeStanding[], target: number): TargetRow[] {
  return sorted(standings).map((standing) => ({
    standing,
    progress: target > 0 ? Math.min(standing.metres / target, 1) : 0,
    isDone: target > 0 && standing.metres >= target,
  }));
}

export const clubTotal = (standings: readonly ChallengeStanding[]): number => standings.reduce((sum, s) => sum + s.metres, 0);

/** Who rowed the most, most first (ties by name); rowers with nothing yet left out. */
export const contributors = (standings: readonly ChallengeStanding[]): ChallengeStanding[] => sorted(standings.filter((s) => s.metres > 0));

/** The squads in the challenge, best metres per rower first (ties: the bigger total). A rower in two of the squads counts
 * for both; a squad with nobody in it has 0. */
export function squadRows(standings: readonly ChallengeStanding[], squads: readonly SquadLike[], ids: readonly string[]): SquadRow[] {
  const rows: SquadRow[] = [];
  for (const id of ids) {
    const squad = squads.find((s) => s.id === id);
    if (!squad) continue;
    const members = sorted(standings.filter((s) => s.squadIds.includes(id) || squad.memberIds.includes(s.userId)));
    const totalM = members.reduce((sum, m) => sum + m.metres, 0);
    rows.push({ id, name: squad.name, members, totalM, perRowerM: members.length === 0 ? 0 : Math.trunc(totalM / members.length) });
  }
  return rows.sort((a, b) => (a.perRowerM !== b.perRowerM ? b.perRowerM - a.perRowerM : b.totalM - a.totalM));
}

/** Where a rower stands among others by metres: 1 is first. */
export function place(userId: string, standings: readonly ChallengeStanding[]): number | null {
  const index = sorted(standings).findIndex((s) => s.userId === userId);
  return index < 0 ? null : index + 1;
}

// MARK: - Erg events

export interface ErgEvent {
  id: string;
  clubId: string;
  title: string;
  distanceM: number | null;
  durationMs: number | null;
  startsAt: Date;
  endsAt: Date;
}

export interface ErgEventResult {
  userId: string;
  displayName: string;
  distanceM: number;
  timeMs: number;
  /** "M" or "F" when the rower has set it. */
  gender?: string | null;
  /** "senior" or "novice" when set. */
  category?: string | null;
}

/** How long after the window a piece can still be posted for it. */
export const postingGraceMs = 6 * 3_600_000;

/** How far a timed piece may stop from its target and still count (StandardTest.finishTolerance). */
export const finishTolerance = (durationMs: number): number => Math.max(Math.min(2000, Math.trunc(durationMs / 20)), Math.trunc(durationMs / 100));

/** "2k", "750m", "30min", "1min 30s", as club tests are named. */
export function pieceLabel(piece: { distanceM: number | null; durationMs: number | null }): string {
  if (piece.distanceM !== null) return piece.distanceM % 1000 === 0 ? `${piece.distanceM / 1000}k` : `${piece.distanceM}m`;
  const seconds = Math.trunc((piece.durationMs ?? 0) / 1000);
  if (seconds % 60 === 0) return `${seconds / 60}min`;
  return seconds < 60 ? `${seconds}s` : `${Math.trunc(seconds / 60)}min ${seconds % 60}s`;
}

/** Whether a piece counts: the distance exactly, or the time within the finish-line tolerance. */
export function accepts(event: ErgEvent, distanceM: number, timeMs: number): boolean {
  if (event.distanceM !== null) return distanceM === event.distanceM;
  if (event.durationMs === null) return false;
  return Math.abs(timeMs - event.durationMs) <= finishTolerance(event.durationMs);
}

/** From its start until six hours after its end: a post can count for it. */
export const isOpenForPosting = (event: ErgEvent, now: Date): boolean =>
  now.getTime() >= event.startsAt.getTime() && now.getTime() <= event.endsAt.getTime() + postingGraceMs;

/** A distance is raced on time (fastest first); a time on distance (furthest first). */
export const isRacedOnTime = (event: Pick<ErgEvent, "distanceM">): boolean => event.distanceM !== null;

export function eventStatus(event: ErgEvent, now: Date): Status {
  if (now < event.startsAt) return "upcoming";
  if (now > event.endsAt) return "finished";
  return "running";
}

/** The board in order: fastest first for a distance, furthest first for a time (ties by name). */
export function eventBoard(results: readonly ErgEventResult[], event: ErgEvent): ErgEventResult[] {
  return [...results].sort((a, b) => {
    if (isRacedOnTime(event) && a.timeMs !== b.timeMs) return a.timeMs - b.timeMs;
    if (!isRacedOnTime(event) && a.distanceM !== b.distanceM) return b.distanceM - a.distanceM;
    return byName(a.displayName, b.displayName);
  });
}

/** A result's split per 500 metres in milliseconds. */
export const splitMs = (r: Pick<ErgEventResult, "distanceM" | "timeMs">): number => (r.distanceM > 0 ? (r.timeMs * 500) / r.distanceM : 0);

// MARK: - The editor (ChallengeEditorViewModel.problem)

export interface ChallengeDraft {
  kind: ChallengeKind;
  title: string;
  targetM: number | null;
  squadIds: readonly string[];
  /** How many squads the club has. */
  squadCount: number;
  startsOn: string;
  endsOn: string;
}

/** What's missing, in plain words; null when it can be saved. */
export function problem(d: ChallengeDraft): string | null {
  if (d.title.trim() === "") return "Give the challenge a name.";
  if (d.kind === "squads") {
    if (d.squadCount < 2) return "Squad against squad needs two squads: make them in Squads first.";
    if (d.squadIds.length < 2) return "Choose at least two squads.";
  } else if (d.targetM === null || d.targetM < 1000) {
    return "Set the metres to aim for: 1,000 or more.";
  }
  const start = parseDay(d.startsOn);
  const end = parseDay(d.endsOn);
  if (start && end) {
    const length = dayGap(start, end);
    if (length < 0) return "The challenge has to end on or after the day it starts.";
    if (length > 366) return "A challenge can last up to a year.";
  }
  return null;
}

// MARK: - Challenges and erg events in one list (ChallengesViewModel.items)

export type ListItem = { type: "challenge"; challenge: Challenge } | { type: "event"; event: ErgEvent };

const startKey = (item: ListItem): number => item.type === "event" ? item.event.startsAt.getTime() : (parseDay(item.challenge.startsOn)?.getTime() ?? Infinity);
/** A challenge ends when its last day does. */
const endKey = (item: ListItem): number => {
  if (item.type === "event") return item.event.endsAt.getTime();
  const end = parseDay(item.challenge.endsOn);
  return end ? new Date(end.getFullYear(), end.getMonth(), end.getDate() + 1).getTime() : -Infinity;
};

/** The list's groups with challenges and erg events together: On now, what ends soonest first; Coming up, what starts soonest
 * first; Finished, the most recent first. */
export function listGroups(challenges: readonly Challenge[], events: readonly ErgEvent[], now: Date): { onNow: ListItem[]; comingUp: ListItem[]; finished: ListItem[] } {
  const today = day(now);
  const by = (wanted: Status): ListItem[] => [
    ...challenges.filter((c) => status(c, today) === wanted).map((challenge): ListItem => ({ type: "challenge", challenge })),
    ...events.filter((e) => eventStatus(e, now) === wanted).map((event): ListItem => ({ type: "event", event })),
  ];
  return {
    onNow: by("running").sort((a, b) => endKey(a) - endKey(b)),
    comingUp: by("upcoming").sort((a, b) => startKey(a) - startKey(b)),
    finished: by("finished").sort((a, b) => endKey(b) - endKey(a)),
  };
}

// MARK: - The erg event editor (ErgEventEditorViewModel.problem)

export interface ErgEventDraft {
  title: string;
  isDistance: boolean;
  /** Whole metres, or null when empty. */
  distanceM: number | null;
  /** The time in milliseconds, or null when empty or unreadable. */
  durationMs: number | null;
  /** Whether something is typed in the time box, even if it can't be read. */
  timeTyped: boolean;
  startsAt: Date;
  endsAt: Date;
}

/** What's missing, in plain words; null when it can be saved. */
export function ergEventProblem(d: ErgEventDraft): string | null {
  if (d.title.trim() === "") return "Give the event a name.";
  if (d.isDistance) {
    if (d.distanceM === null || d.distanceM < 100 || d.distanceM > 100_000) return "Set the distance: 100 to 100,000 metres.";
  } else {
    if (d.timeTyped && d.durationMs === null) return "That isn’t a time: minutes and seconds go up to 59.";
    if (d.durationMs === null || d.durationMs < 30_000 || d.durationMs > 7_200_000) return "Set the time: 30 seconds to 2 hours.";
  }
  if (d.endsAt.getTime() <= d.startsAt.getTime()) return "The event has to end after it starts.";
  if ((d.endsAt.getTime() - d.startsAt.getTime()) / 1000 > 14 * 86_400) return "A club test day can last up to two weeks.";
  return null;
}
