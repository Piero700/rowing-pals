// Needs doing (decision 130; first built as Needs you, spec §2.2): the lines the coach has to deal with, as plain functions
// of what was loaded: the shown week's and the next one's (not answered, boats, registers), the rowers coming less, and the
// progress lines (no faster in 4 weeks, no erg posts), all in the same `NeedLine` list. `needsDoing.ts` groups them.
import { PUBLISH_LABELS, publishState } from "../boats/waterSessionModel";
import { addDays, dayLabel, dayText, parseDay, percentText, share, shortDay, time, totalsOf, weekStart } from "../rules/calendarRules";
import type { Totals } from "../rules/calendarRules";
import type { AttendanceMark, ClubMember, Practice, WeekStart } from "../rules/calendarTypes";
import { seats } from "../rules/boatRules";
import { rowerGroupOf, type RowerGroup } from "../rules/rowerGroup";
import type { SessionBoat } from "../boats/boatService";
import type { WaterSession } from "../rules/calendarTypes";
import { NEEDS } from "../tokens";
import type { NextWeekData } from "../calendar/calendarTypes";
import { registerDue } from "../calendar/registerModel";
import { lookOf } from "../calendar/v2/weekAgenda";
import { changeText, hasErgPosts, improved, improvedTone, lastWeeks } from "../compare/compareRules";
import type { SquadPredictions } from "../predictions/computePredictions";
import { isoDay } from "../predictions/predictionHistory";
import type { RosterData } from "../predictions/rosterData";
import { predictedTime } from "../rules/coachingRules";
import { startOfDay } from "../rules/dates";

export type NeedKind = "notAnswered" | "comingLess" | "notFaster" | "noErgPosts" | "boatUnfinished" | "notCrewed" | "registerNotTaken"
  // The club's own jobs (decision 137, `clubNeeds.ts`): fees, race entries, damage reports and safety on outings.
  | "feeOverdue" | "feeSaysPaid" | "raceEntriesClosing" | "raceBrMissing" | "damage" | "safetyTests" | "launchDriver";
/** `open` goes to the line's own `to` with its own `fixLabel`; `remindFee` reminds the line's `userIds` of its fee. */
export type NeedFix = "remind" | "openRower" | "seePieces" | "addTestScore" | "crewBoat" | "takeRegister" | "open" | "remindFee";

/** One fact opened under a line ("Attendance · 4 wks", "50%"). Only facts that are really known are listed. */
export interface NeedFact {
  label: string;
  value: string;
  /** "warn" is the amber of a number that is the reason for the line. */
  tone?: "warn";
}

export interface NeedLine {
  kind: NeedKind;
  rowerId?: string;
  sessionId?: string;
  /** The session to plan boats for, when it has no outing of its own yet. */
  practiceId?: string;
  /** What the line's session is called (boat lines). */
  sessionTitle?: string;
  /** The week a "not answered" line asks about, and how it is said: "next week". */
  week?: { from: Date; name: string };
  /** What is true now, in short. A ✓ holds while this stays the same and lapses when it changes. */
  stamp: string;
  /** The squads the session is for (a register line); none for the whole club. */
  squadIds?: readonly string[];
  /** The boat a boat line is about; none for "not crewed yet". */
  boatId?: string;
  /** How many seats of the boat are empty (a boat line only). */
  emptySeats?: number;
  text: string;
  fix: NeedFix;
  /** Stable across loads and unique in the list: what a ✓ is remembered by. */
  key: string;
  /** The rower's name, or the boat's. */
  name: string;
  /** The rower's group (its colour); null for a boat. */
  group: RowerGroup | null;
  facts: NeedFact[];
  /** The context line: the session the line is about (its day and time), and what kind it is. */
  aboutDay?: Date;
  aboutKind?: "practice" | "water" | "land";
  /** When the line's reason began, or "never" for a rower with no erg post at all. */
  openSince?: Date | "never";
  /** What the round mark beside a club line shows instead of initials: "£", "R", "!" or "S" (decision 137). */
  badge?: string;
  /** Where an `open` line's button goes, and what it says. A `remindFee` line's button says `fixLabel` too. */
  to?: string;
  fixLabel?: string;
  /** What the session's card on the week says about it while the line is open ("No launch driver", "2 with no swim test"). */
  cardNote?: string;
  /** The fee a `remindFee` line reminds, and who of it. */
  feeId?: string;
  userIds?: readonly string[];
}

export const FIX_LABELS: Record<NeedFix, string> = {
  remind: "Remind",
  openRower: "Open rower",
  seePieces: "See pieces",
  addTestScore: "Add a test score",
  crewBoat: "Crew boat",
  takeRegister: "Take register",
  open: "Open",
  remindFee: "Remind",
};

/** What the week's lines are worked out from (NeedsYouService.load). */
export interface NeedsWeekData {
  weekStartsOn: WeekStart;
  /** The club's rowing members. */
  members: ClubMember[];
  /** The first day of the week on show. */
  from: Date;
  /** Its practices, and those of the week after it, with who each is for and who answered. */
  shownWeek: NextWeekData;
  nextWeek: NextWeekData;
  /** The club's practices of the last four weeks (cancelled ones too); the register's marks for them and for the two
   * weeks' practices. */
  practices: Practice[];
  marks: AttendanceMark[];
  /** The club's outings of those two weeks and their boats. */
  water: { sessions: WaterSession[]; boats: SessionBoat[] };
}


/** Whole-number percent text of a share, "50%". */
const pct = (t: Totals) => percentText(t) ?? "–";

/** The marks that count towards the last four weeks to `today`: practices that aren't cancelled, from 27 days back to the
 * end of today (as Attendance's 4 weeks). */
export function windowMarks(data: NeedsWeekData, today: Date): AttendanceMark[] {
  const from = addDays(startOfDay(today), 1 - NEEDS.weeks * 7);
  const to = addDays(startOfDay(today), 1);
  const ids = new Set(data.practices.filter((p) => !p.cancelled && p.startsAt >= from && p.startsAt < to).map((p) => p.id));
  return data.marks.filter((m) => ids.has(m.practiceId));
}

/** Each rower's attendance over the last four weeks (Present and Late attend, Excused left out). */
export function attendanceOf(data: NeedsWeekData, today: Date): Map<string, Totals> {
  const marks = windowMarks(data, today);
  return new Map(data.members.map((m) => [m.id, totalsOf(marks, new Set([m.id]))]));
}

/** How many of the sessions a rower was asked about they have answered. */
export interface Answers {
  answered: number;
  of: number;
}

/** For everyone asked to at least one of these sessions that isn't cancelled, how many they were asked about and how many
 * they answered. Answered means all of them (decision 129). */
export function answersOf(week: Pick<NextWeekData, "practices" | "audiences" | "responses">): Map<string, Answers> {
  const result = new Map<string, Answers>();
  for (const p of week.practices.filter((x) => !x.cancelled)) {
    const said = new Set((week.responses[p.id] ?? []).filter((r) => r.answer !== null).map((r) => r.userId));
    for (const u of week.audiences[p.id] ?? []) {
      const a = result.get(u) ?? { answered: 0, of: 0 };
      result.set(u, { answered: a.answered + (said.has(u) ? 1 : 0), of: a.of + 1 });
    }
  }
  return result;
}

const allAnswered = (a: Answers): boolean => a.answered === a.of;

/** Everyone asked to a session next week, and those who answered every one they were asked about. */
export function nextWeekAnswers(data: Pick<NeedsWeekData, "nextWeek">): { audience: Set<string>; answered: Set<string> } {
  const all = answersOf(data.nextWeek);
  return { audience: new Set(all.keys()), answered: new Set([...all].filter(([, a]) => allAnswered(a)).map(([id]) => id)) };
}

/** "this week", "next week", "last week" or "the week of 4 Jan". */
export function weekName(from: Date, today: Date, startsOn: WeekStart): string {
  const current = weekStart(today, startsOn);
  for (const [by, name] of [[0, "this week"], [7, "next week"], [-7, "last week"]] as const) {
    if (dayText(addDays(current, by)) === dayText(from)) return name;
  }
  return `the week of ${shortDay(from)}`;
}

/** The rowers who still have a session to answer for in the shown week, then in the one after it. Only a session that
 * hasn't started asks anyone; the count is over the whole week, so it doesn't change as the week's sessions pass. */
export function answerLines(data: NeedsWeekData, now: Date): NeedLine[] {
  const attendance = attendanceOf(data, now);
  return [{ week: data.shownWeek, from: data.from }, { week: data.nextWeek, from: addDays(data.from, 7) }].flatMap(({ week, from }) => {
    const answers = answersOf(week);
    const name = weekName(from, now, data.weekStartsOn);
    const ahead = week.practices.filter((p) => !p.cancelled && p.startsAt > now).sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
    const said = new Map(ahead.map((p) => [p.id, new Set((week.responses[p.id] ?? []).filter((r) => r.answer !== null).map((r) => r.userId))]));
    return data.members.flatMap((m): NeedLine[] => {
      const a = answers.get(m.id);
      const first = ahead.find((p) => week.audiences[p.id]?.has(m.id) && !said.get(p.id)?.has(m.id));
      if (!a || !first) return [];
      return [{
        ...about(m), kind: "notAnswered", fix: "remind", key: `notAnswered:${dayText(from)}:${m.id}`, stamp: `${a.answered} of ${a.of}`,
        week: { from, name }, aboutDay: first.startsAt, aboutKind: first.kind === "practice" ? "practice" : "land", openSince: weekStart(now, data.weekStartsOn),
        text: a.answered === 0 ? `Hasn’t said if they can come ${name}` : `Has answered ${a.answered} of ${a.of} sessions ${name}`,
        facts: [{ label: `Sessions ${name}`, value: String(a.of) }, ...attendanceFacts(attendance.get(m.id))],
      }];
    });
  });
}

const about = (m: ClubMember) => ({ rowerId: m.id, name: m.displayName, group: rowerGroupOf(m) });

const attendanceFacts = (t: Totals | undefined): NeedFact[] =>
  t && t.counted > 0 ? [{ label: `Attendance · ${NEEDS.weeks} wks`, value: pct(t), tone: (share(t) ?? 1) < NEEDS.attendanceBelow ? "warn" : undefined }] : [];

/** The rowers who came to fewer than 70% of at least four sessions over the last four weeks. Members come by name, so
 * lines do too. */
export function attendanceLines(data: NeedsWeekData, now: Date): NeedLine[] {
  const attendance = attendanceOf(data, now);
  return data.members.flatMap((m): NeedLine[] => {
    const t = attendance.get(m.id);
    if (!t || t.counted < NEEDS.minPractices || (share(t) ?? 1) >= NEEDS.attendanceBelow) return [];
    return [{
      ...about(m), kind: "comingLess", fix: "openRower", key: `comingLess:${m.id}`, stamp: pct(t), openSince: addDays(startOfDay(now), 1 - NEEDS.weeks * 7),
      text: `Came to ${pct(t)} of sessions in the last ${NEEDS.weeks} weeks`, facts: [...attendanceFacts(t), { label: "Sessions counted", value: String(t.counted) }],
    }];
  });
}

/** A line as the person it is about reads it: a coach who rows sees "You haven't said…", not their own name in the third
 * person. Lines about anyone else are unchanged. */
export function lineText(line: NeedLine, myId: string): string {
  if (myId === "" || line.rowerId !== myId) return line.text;
  return line.text
    .replace(/^Hasn’t said if they can/, "You haven’t said if you can")
    .replace(/^Has answered/, "You have answered")
    .replace(/^Came to/, "You came to");
}

/** The sessions that ended over two hours ago with nobody marked, latest first: those of the shown week and the one
 * after, and with this week on show those of the last seven days too, so Sunday's isn't lost on Monday (decision 129).
 * Cancelled ones are left out. */
export function registerLines(data: NeedsWeekData, now: Date): NeedLine[] {
  const isThisWeek = dayText(data.from) === dayText(weekStart(now, data.weekStartsOn));
  const week = addDays(startOfDay(now), -NEEDS.registerDays);
  const from = isThisWeek && week < data.from ? week : data.from;
  const to = addDays(data.from, 14);
  const marked = new Set(data.marks.map((m) => m.practiceId));
  const all = new Map([...data.practices, ...data.shownWeek.practices, ...data.nextWeek.practices].map((p) => [p.id, p]));
  return [...all.values()]
    .filter((p) => !p.cancelled && p.startsAt >= from && p.startsAt < to && registerDue(p, now) && !marked.has(p.id))
    .sort((a, b) => b.startsAt.getTime() - a.startsAt.getTime())
    .map((p): NeedLine => ({
      kind: "registerNotTaken", fix: "takeRegister", key: `registerNotTaken:${p.id}`, stamp: "not taken", sessionId: p.id, squadIds: p.squadIds,
      name: p.title ?? "Session", group: null, text: "Register not taken", aboutDay: p.startsAt, facts: [],
    }));
}

/** The boat lines, for what is still ahead (today included) in the shown week and the one after: "Not crewed yet" for an
 * outing with no boats, whether or not its boats have been planned, and for each boat with an empty seat or not published
 * a line saying which. */
export function boatLines(data: NeedsWeekData, today: Date): NeedLine[] {
  const day = startOfDay(today);
  const from = data.from > day ? data.from : day;
  const to = addDays(data.from, 14);
  const ahead = (d: Date) => d >= from && d < to;
  const practices = [...data.shownWeek.practices, ...data.nextWeek.practices];
  const squadsOf = new Map(practices.map((p) => [p.id, p.squadIds]));
  const planned = new Set(data.water.sessions.map((s) => s.practiceId));
  const lines: [Date, NeedLine][] = [];
  for (const p of practices) {
    if (p.cancelled || !ahead(p.startsAt) || planned.has(p.id) || lookOf(p) !== "outing") continue;
    const title = p.title ?? "Outing";
    lines.push([p.startsAt, {
      kind: "notCrewed", practiceId: p.id, squadIds: p.squadIds, name: title, sessionTitle: title, group: null, fix: "crewBoat", key: `notCrewed:${p.id}`,
      stamp: "no boats", aboutDay: p.startsAt, aboutKind: "water", text: "Not crewed yet", facts: [],
    }]);
  }
  for (const session of data.water.sessions) {
    if (!ahead(session.startsAt)) continue;
    const about = {
      sessionId: session.id, sessionTitle: session.title, squadIds: (session.practiceId && squadsOf.get(session.practiceId)) || undefined,
      group: null, fix: "crewBoat", aboutDay: session.startsAt, aboutKind: "water",
    } as const;
    const boats = data.water.boats.filter((b) => b.sessionId === session.id).sort((a, b) => a.position - b.position);
    if (boats.length === 0) {
      lines.push([session.startsAt, { ...about, kind: "notCrewed", name: session.title, key: `notCrewed:${session.practiceId ?? session.id}`, stamp: "no boats", text: "Not crewed yet", facts: [] }]);
    }
    for (const boat of boats) {
      const total = seats(boat.boatType).length;
      const filled = boat.seats.filter((s) => seats(boat.boatType).includes(s.seat)).length;
      const empty = Math.max(0, total - filled);
      const state = publishState(boat);
      const notSent = state !== "published";
      if (empty === 0 && !notSent) continue;
      const reasons = [empty > 0 ? `${empty} empty seat${empty === 1 ? "" : "s"}` : null, state === "not" ? "not published to the crew yet" : state === "changed" ? "changed since published" : null].filter(Boolean).join(", ");
      lines.push([session.startsAt, {
        ...about, kind: "boatUnfinished", boatId: boat.id, emptySeats: empty, name: boat.name || "Boat", key: `boatUnfinished:${boat.id}`, stamp: reasons,
        text: `${session.title}: ${reasons.charAt(0).toUpperCase()}${reasons.slice(1)}`,
        facts: [
          { label: "Seats filled", value: `${filled} of ${total}`, tone: empty > 0 ? "warn" : undefined },
          { label: "Published", value: PUBLISH_LABELS[state] },
        ],
      }]);
    }
  }
  return lines.sort(([a], [b]) => a.getTime() - b.getTime()).map(([, line]) => line);
}

// MARK: - Progress lines

/** The days progress is judged between: four weeks ago (the EARLIEST, so `loadRosterData` reads from it) and today. These are
 * Rowers' "4 weeks" period ends, so Needs doing and Rowers work out the same change. */
export function progressDays(today: Date): Date[] {
  const period = lastWeeks(NEEDS.weeks, today);
  return [period.from, period.to];
}

/** What the progress lines are worked out from. `predictions` is null while they aren't known (still working out, or the
 * run failed): then only the line that needs none, "No erg posts", is made. */
export interface ProgressInput {
  roster: RosterData;
  /** The club's rowing members, for who coxes (as Compare: `side` is "cox"). */
  members: ClubMember[];
  predictions: SquadPredictions | null;
}

const predictionOn = (p: SquadPredictions, id: string, day: Date) => p.get(id)?.get(isoDay(day)) ?? null;

/** Every non-cox rower's change in predicted 2k split over four weeks (Rowers' 2k trend: null unless both ends can be
 * shown), the rower's profile with it. */
function changes(input: ProgressInput, today: Date) {
  const [from, to] = progressDays(today);
  const coxes = new Set(input.members.filter((m) => m.side === "cox").map((m) => m.id));
  const last = isoDay(to);
  // The same 90 days as "No erg posts", so a rower never gets both lines.
  const recent = input.roster.sessions.filter((s) => s.session_date >= isoDay(addDays(startOfDay(today), -NEEDS.noErgDays)));
  return input.roster.profiles.filter((p) => !coxes.has(p.id)).map((p) => {
    // A prediction that comes only from a declared best (no erg post) isn't progress: Compare shows "No erg posts" there.
    const posted = hasErgPosts(recent, p.id, last);
    const start = input.predictions && posted ? predictionOn(input.predictions, p.id, from) : null;
    const end = input.predictions && posted ? predictionOn(input.predictions, p.id, to) : null;
    return { profile: p, change: improved(start, end), end };
  });
}

/** "Getting faster" (rowers at or under −0.3 s/500m, of rowers with a change): the counts. Null without predictions. */
export function fasterTally(input: ProgressInput, today: Date): { faster: number; counted: number } | null {
  if (input.predictions === null) return null;
  const withChange = changes(input, today).filter((c) => c.change !== null);
  return { faster: withChange.filter((c) => improvedTone(c.change) === "faster").length, counted: withChange.length };
}

/** The progress lines. "2k trend +0.4 s/500m over 4 weeks" when the predicted 2k split now minus four weeks ago is above
 * −0.3 s/500m (both predictions showable, rounded to tenths as Compare shows it). "No erg posts" when the rower has no erg
 * session in the last 90 days and no declared best. A cox is never listed. */
export function progressLines(input: ProgressInput, today: Date): NeedLine[] {
  const coxes = new Set(input.members.filter((m) => m.side === "cox").map((m) => m.id));
  const base = (p: RosterData["profiles"][number]) => ({ rowerId: p.id, name: p.display_name, group: rowerGroupOf(p) });
  const lines: NeedLine[] = [];
  for (const { profile: p, change, end } of changes(input, today)) {
    if (change === null || improvedTone(change) !== "notFaster") continue;
    lines.push({
      ...base(p), kind: "notFaster", fix: "seePieces", key: `notFaster:${p.id}`, stamp: changeText(change), openSince: addDays(startOfDay(today), 1 - NEEDS.weeks * 7),
      text: `2k trend ${changeText(change)}/500m over ${NEEDS.weeks} weeks`,
      facts: [
        { label: `Predicted 2k split · ${NEEDS.weeks} wks`, value: `${changeText(change)}/500m`, tone: "warn" },
        ...(end && predictedTime(end) ? [{ label: "Predicted 2k", value: predictedTime(end) as string }] : []),
      ],
    });
  }
  const earliest = isoDay(addDays(startOfDay(today), -NEEDS.noErgDays));
  const last = isoDay(today);
  // Without the declared bests ("No erg posts" can't be judged) the line is left out rather than guessed.
  for (const p of input.roster.declaredBestsFailed ? [] : input.roster.profiles) {
    if (coxes.has(p.id)) continue;
    const posted = input.roster.sessions.some((s) => s.user_id === p.id && s.session_date >= earliest && s.session_date <= last);
    const declared = input.roster.declaredBests.some((b) => b.user_id === p.id);
    if (posted || declared) continue;
    const lastPost = input.roster.sessions.filter((s) => s.user_id === p.id).map((s) => s.session_date).sort().pop();
    lines.push({
      ...base(p), kind: "noErgPosts", fix: "addTestScore", key: `noErgPosts:${p.id}`, stamp: lastPost ?? "never", openSince: (lastPost && parseDay(lastPost)) || "never",
      text: "No erg posts", facts: [{ label: "Erg posts · 90 days", value: "0" }],
    });
  }
  return lines;
}

/** How the progress lines stand: still being worked out, all there, only "No erg posts" (the prediction run failed), or
 * not available (the roster couldn't be read). A failure is never "all fine". */
export type ProgressStatus = "loading" | "ready" | "noPredictions" | "failed";

/** Fewer than half of an audience can come. */
export const isAmber = (available: number, audience: number): boolean => audience > 0 && available < audience * NEEDS.amberBelow;
