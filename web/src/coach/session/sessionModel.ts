// The session page's tabs (decision 130): which a session has, which it opens on, and who is coming.
import { lookOf, type AgendaSession } from "../calendar/v2/weekAgenda";
import { whosComing, type ComingRow } from "../calendar/v2/whosComing";
import type { ClubMember, CoachWorkout, Practice, PracticeResponse, WaterSession } from "../rules/calendarTypes";
import { dayText } from "../rules/calendarRules";
import { workoutsInside } from "../rules/practiceFold";
import type { RowerGroup } from "../rules/rowerGroup";

export type SessionTab = "coming" | "boats" | "register" | "results" | "notes";
export const TAB_LABEL: Record<SessionTab, string> = {
  coming: "Who’s coming", boats: "Boats", register: "Register", results: "Results", notes: "Notes",
};

/** An answer with who gave it when it wasn't the rower. */
export interface SessionAnswer extends PracticeResponse {
  answeredBy: string | null;
}

export interface SessionData {
  practice: Practice;
  audience: Set<string>;
  responses: SessionAnswer[];
  /** When each rower was last reminded about this session. */
  reminders: Map<string, Date>;
  members: ClubMember[];
  squadText: string;
  waters: WaterSession[];
  /** The erg sessions in it: the one that is its plan, and any set on their own inside its time. */
  ergs: CoachWorkout[];
  weekStartsOn: "monday" | "sunday";
}

/** The erg session whose answers this session asks for, or null. */
export const ownErg = (d: Pick<SessionData, "practice" | "ergs">): CoachWorkout | null =>
  d.ergs.find((w) => w.practiceId === d.practice.id) ?? null;

export const lookOfSession = (p: Practice): AgendaSession["look"] => lookOf(p);

/** The erg sessions of a day that belong in this session. */
export const ergsIn = (practice: Practice, workouts: readonly CoachWorkout[]): CoachWorkout[] => [
  ...workouts.filter((w) => w.practiceId === practice.id),
  ...(practice.cancelled ? [] : workoutsInside(practice, workouts.filter((w) => !w.practiceId))),
];

/** Its tabs in order. `asked` is the address's tab: Plan boats opens Boats on an old plain session that has none yet. */
export function tabsFor(d: Pick<SessionData, "practice" | "waters" | "ergs">, asked: string | null): SessionTab[] {
  const look = lookOfSession(d.practice);
  const { cancelled } = d.practice;
  const boats = d.waters.length > 0 || (!cancelled && (look === "outing" || (look === "session" && asked === "boats")));
  return [
    "coming",
    ...(boats ? ["boats" as const] : []),
    ...(cancelled ? [] : ["register" as const]),
    ...(d.ergs.length > 0 ? ["results" as const] : []),
    "notes",
  ];
}

/** Who's coming until it starts, then the register. */
export const openingTab = (p: Pick<Practice, "startsAt" | "cancelled">, now: Date): SessionTab =>
  p.cancelled || now < p.startsAt ? "coming" : "register";

/** A register can be taken from the day of the session on. */
export const registerOpen = (p: Pick<Practice, "startsAt">, now: Date): boolean => dayText(p.startsAt) <= dayText(now);

export interface AnswerRow extends ComingRow {
  /** The coach who answered for them. */
  answeredBy: string | null;
  /** When they were last reminded; only while they haven't answered. */
  remindedAt: Date | null;
  /** They have a member record, so they can be answered for and reminded. */
  known: boolean;
}

export function answerRows(d: Pick<SessionData, "audience" | "responses" | "members" | "reminders">): Record<RowerGroup, AnswerRow[]> {
  const by = new Map(d.responses.map((r) => [r.userId, r.answeredBy]));
  const known = new Set(d.members.map((m) => m.id));
  const rows = whosComing(d.audience, d.responses, d.members);
  return Object.fromEntries(Object.entries(rows).map(([group, people]) => [group, people.map((r): AnswerRow => ({
    ...r, answeredBy: r.mark === "none" ? null : by.get(r.id) ?? null, remindedAt: r.mark === "none" ? d.reminders.get(r.id) ?? null : null, known: known.has(r.id),
  }))])) as Record<RowerGroup, AnswerRow[]>;
}

/** Available, can't, no answer, and the coxes among the available. */
export function answerCounts(rows: Record<RowerGroup, AnswerRow[]>): { going: number; cant: number; none: number; coxes: number } {
  const all = Object.values(rows).flat();
  const of = (mark: ComingRow["mark"]) => all.filter((r) => r.mark === mark).length;
  return { going: of("going"), cant: of("cant"), none: of("none"), coxes: all.filter((r) => r.mark === "going" && r.cox).length };
}
