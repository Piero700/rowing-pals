// What the calendar's service reads and writes: the drafts a coach fills in (CalendarService.PracticeDraft and
// EventDraft) and the month as it is loaded. The row shapes themselves are in `../rules/calendarTypes`.
import type {
  AttendanceMark, AttendanceMarkLogEntry, ClubEvent, ClubMember, CoachWorkout, ClubTerm, EventResponse, Practice, PracticeKind,
  PracticeResponse, WaterSession, WeekStart,
} from "../rules/calendarTypes";

/** What a coach fills in on New or Edit practice. The plan itself goes to `savePracticeWithPlan` beside it. */
export interface PracticeDraft {
  title: string;
  place: string;
  startsAt: Date;
  endsAt: Date;
  /** Squads it's for; empty for the whole club. */
  squadIds: string[];
  /** Every week on the same day until this day; null for a one-off. */
  repeatUntil: Date | null;
  remind: boolean;
  /** A weights or mixed session's kind (decision 116); "practice" has no plan. */
  kind: PracticeKind;
}

/** What a coach fills in on New race or event. */
export interface EventDraft {
  kind: "race" | "event";
  name: string;
  firstDay: Date;
  lastDay: Date;
  place: string;
  note: string;
  asksAvailability: boolean;
  squadIds: string[];
}

/** A race or event as the coach reads it (ClubEvent.swift). */
export interface CalendarEvent extends ClubEvent {
  place: string | null;
  note: string | null;
  asksAvailability: boolean;
  squadIds: string[];
}

/** A water session's boats as `boatsLine` needs them: how many, how many rowers, how many sent. */
export interface BoatCounts {
  boats: number;
  rowers: number;
  sent: number;
}

/** The month the coach's Calendar shows, every day of its weeks included (CoachCalendarViewModel.load). */
export interface MonthData {
  weekStartsOn: WeekStart;
  /** Local midnight of the first day shown, and of the day after the last. */
  from: Date;
  to: Date;
  practices: Practice[];
  /** Who each practice is for, by practice id. */
  practiceAudiences: Record<string, Set<string>>;
  /** Answers to the practices, by practice id. */
  responses: Record<string, PracticeResponse[]>;
  events: CalendarEvent[];
  eventAudiences: Record<string, Set<string>>;
  eventResponses: Record<string, EventResponse[]>;
  waterSessions: WaterSession[];
  /** Boat, rower and sent counts by water session id; a session with no boats has no entry. */
  waterBoats: Record<string, BoatCounts>;
  /** Boat names by water session id, in crewing order (the coach web's agenda); absent when not read. */
  waterBoatNames?: Record<string, string[]>;
  terms: ClubTerm[];
  /** Land sessions (coach workouts) on the days shown. */
  workouts: CoachWorkout[];
  /** Squad names by id, for "Whole club" or the squads a practice is for. */
  squadNames: Record<string, string>;
}

/** Next week's practices, for the availability card (CoachCalendarViewModel.nextWeekPractices). */
export interface NextWeekData {
  practices: Practice[];
  audiences: Record<string, Set<string>>;
  responses: Record<string, PracticeResponse[]>;
}

/** Who's available's week (AvailabilityViewModel): the practices that aren't cancelled with who each is for and who
 * answered, and the races and events that ask who can come. */
export interface AvailabilityWeekData {
  weekStartsOn: WeekStart;
  /** The week's seven days, local midnights. */
  days: Date[];
  practices: Practice[];
  audiences: Record<string, Set<string>>;
  responses: Record<string, PracticeResponse[]>;
  events: CalendarEvent[];
  eventAudiences: Record<string, Set<string>>;
  eventResponses: Record<string, EventResponse[]>;
}

/** A squad with its members (Core/Models/Squad). */
export interface Squad {
  id: string;
  name: string;
  memberIds: string[];
}

/** What the register reads (RegisterViewModel.load): the practice, who it's for and what each said and did, the marks
 * saved so far and their log, the squads' names, who posted a session that day and the names of whoever last changed a
 * mark. `members` are the rowers it's for plus anyone marked before they left the squad. */
export interface RegisterData {
  practice: Practice;
  /** The signed-in coach, shown as "You" in change lines. */
  viewerId: string;
  members: ClubMember[];
  responses: PracticeResponse[];
  marks: AttendanceMark[];
  log: AttendanceMarkLogEntry[];
  /** The club's squads; empty when the practice is for the whole club. */
  squads: Squad[];
  /** Members who posted a session on the practice's day. */
  posted: Set<string>;
  /** Display names of whoever last changed a mark (not the viewer). */
  setterNames: Record<string, string>;
}
