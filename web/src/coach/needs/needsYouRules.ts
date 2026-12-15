// Needs you (spec §2.2): the lines the coach has to deal with, as plain functions of what was loaded: the
// week's lines (not answered, coming less), the boat lines (`boatLines`) and the progress lines (`progressLines`: no
// faster in 4 weeks, no erg posts), all in the same `NeedLine` list.
import { addDays, counts, dayLabel, dayText, parseDay, percentText, share, time, totalsOf, weekStart } from "../rules/calendarRules";
import type { Totals } from "../rules/calendarRules";
import type { AttendanceMark, ClubMember, Practice, WeekStart } from "../rules/calendarTypes";
import { seats } from "../rules/boatRules";
import { rowerGroupOf, type RowerGroup } from "../rules/rowerGroup";
import type { SessionBoat } from "../boats/boatService";
import type { WaterSession } from "../rules/calendarTypes";
import { NEEDS } from "../tokens";
import type { NextWeekData } from "../calendar/calendarTypes";
import { changeText, hasErgPosts, improved, improvedTone, lastWeeks } from "../compare/compareRules";
import type { SquadPredictions } from "../predictions/computePredictions";
import { isoDay } from "../predictions/predictionHistory";
import type { RosterData } from "../predictions/rosterData";
import { predictedTime } from "../rules/coachingRules";
import { startOfDay } from "../rules/dates";

export type NeedKind = "notAnswered" | "comingLess" | "notFaster" | "noErgPosts" | "boatUnfinished" | "notCrewed" | "registerNotTaken";
export type NeedFix = "remind" | "openRower" | "seePieces" | "addTestScore" | "crewBoat" | "takeRegister";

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
}

export const FIX_LABELS: Record<NeedFix, string> = {
  remind: "Remind",
  openRower: "Open rower",
  seePieces: "See pieces",
  addTestScore: "Add a test score",
  crewBoat: "Crew boat",
  takeRegister: "Take register",
};

export type FilterId = "all" | "notAnswered" | "comingLess" | "notImproving" | "emptySeats" | "registers";

/** The filter chips, in order. `live` is false for a chip whose lines aren't built yet; a chip that cannot have a real
 * count isn't shown. All of them are live. */
export const FILTERS: { id: FilterId; label: string; kinds: NeedKind[] | null; live: boolean }[] = [
  { id: "all", label: "All", kinds: null, live: true },
  { id: "notAnswered", label: "Not answered", kinds: ["notAnswered"], live: true },
  { id: "comingLess", label: "Attendance under 70%", kinds: ["comingLess"], live: true },
  { id: "notImproving", label: "2k trend", kinds: ["notFaster", "noErgPosts"], live: true },
  { id: "emptySeats", label: "Empty seats", kinds: ["boatUnfinished", "notCrewed"], live: true },
  { id: "registers", label: "Registers to take", kinds: ["registerNotTaken"], live: true },
];

/** The lines a filter shows. */
export function linesFor(lines: NeedLine[], filter: FilterId): NeedLine[] {
  const kinds = FILTERS.find((f) => f.id === filter)?.kinds;
  return kinds ? lines.filter((l) => kinds.includes(l.kind)) : lines;
}

/** What the week's lines are worked out from (NeedsYouService.load). */
export interface NeedsWeekData {
  weekStartsOn: WeekStart;
  /** The club's rowing members. */
  members: ClubMember[];
  /** Next week's practices with who each is for and who answered. */
  nextWeek: NextWeekData;
  /** The club's practices of the last four weeks (cancelled ones too), and the register's marks for them. */
  practices: Practice[];
  marks: AttendanceMark[];
  /** The club's water sessions of the next seven days and their boats. */
  water: { sessions: WaterSession[]; boats: SessionBoat[] };
}


/** Whole-number percent text of a share, "50%". */
const pct = (t: Totals) => percentText(t) ?? "–";

/** The marks that count towards the last four weeks to `today`: practices that aren't cancelled, from 27 days back to the
 * end of today (as Attendance's 4 weeks). */
function windowMarks(data: NeedsWeekData, today: Date): AttendanceMark[] {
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

/** The week's lines: rowers who haven't said if they can come to every session next week, then rowers coming to fewer than 70% of
 * practices over four weeks. Members come by name, so lines do too. */
export function weekLines(data: NeedsWeekData, today: Date): NeedLine[] {
  const answers = answersOf(data.nextWeek);
  const attendance = attendanceOf(data, today);
  const factsOf = (m: ClubMember): NeedFact[] => {
    const t = attendance.get(m.id);
    return t && t.counted > 0 ? [{ label: "Attendance · 4 wks", value: pct(t), tone: (share(t) ?? 1) < NEEDS.attendanceBelow ? "warn" : undefined }] : [];
  };
  const openPractices = data.nextWeek.practices.filter((p) => !p.cancelled);
  const base = (m: ClubMember) => ({ rowerId: m.id, name: m.displayName, group: rowerGroupOf(m) });
  const planningStart = weekStart(today, data.weekStartsOn);
  // The first session they still have to answer for.
  const firstPractice = (m: ClubMember): Practice | undefined =>
    [...openPractices].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime()).find((p) =>
      data.nextWeek.audiences[p.id]?.has(m.id) && !(data.nextWeek.responses[p.id] ?? []).some((r) => r.userId === m.id && r.answer !== null));

  const notAnswered = data.members.flatMap((m): NeedLine[] => {
    const a = answers.get(m.id);
    if (!a || allAnswered(a)) return [];
    const first = firstPractice(m);
    return [{
      ...base(m), kind: "notAnswered", fix: "remind", key: `notAnswered:${m.id}`,
      aboutDay: first?.startsAt, aboutKind: first?.kind === "practice" ? "practice" : "land", openSince: planningStart,
      text: a.answered === 0 ? "Hasn’t said if they can come next week" : `Has answered ${a.answered} of ${a.of} sessions next week`,
      facts: [{ label: "Sessions next week", value: String(a.of) }, ...factsOf(m)],
    }];
  });
  const comingLess = data.members.flatMap((m): NeedLine[] => {
    const t = attendance.get(m.id);
    if (!t || t.counted < NEEDS.minPractices) return [];
    if ((share(t) ?? 1) >= NEEDS.attendanceBelow) return [];
    return [{ ...base(m), kind: "comingLess", fix: "openRower", key: `comingLess:${m.id}`, openSince: addDays(startOfDay(today), 1 - NEEDS.weeks * 7), text: `Came to ${pct(t)} of sessions in the last ${NEEDS.weeks} weeks`, facts: [
      ...factsOf(m), { label: "Sessions counted", value: String(t.counted) },
    ] }];
  });
  return [...notAnswered, ...comingLess];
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

/** The sessions of the last week that ended over two hours ago with nobody marked, latest first: their register can still
 * be taken (decision 129). Cancelled ones are left out. */
export function registerLines(data: NeedsWeekData, now: Date): NeedLine[] {
  const from = addDays(startOfDay(now), -NEEDS.registerDays);
  const endedBy = now.getTime() - NEEDS.registerAfterMs;
  const marked = new Set(data.marks.map((m) => m.practiceId));
  return data.practices
    .filter((p) => !p.cancelled && p.startsAt >= from && p.endsAt.getTime() <= endedBy && !marked.has(p.id))
    .sort((a, b) => b.startsAt.getTime() - a.startsAt.getTime())
    .map((p): NeedLine => ({
      kind: "registerNotTaken", fix: "takeRegister", key: `registerNotTaken:${p.id}`, sessionId: p.id, squadIds: p.squadIds,
      name: p.title ?? "Session", group: null, text: "Register not taken", aboutDay: p.startsAt, facts: [],
    }));
}

/** The boat lines: for each water session starting in the next seven days (today included), "Not crewed yet" when it has
 * no boats, and for each boat with an empty seat or not sent a line saying which. */
export function boatLines(data: NeedsWeekData, today: Date): NeedLine[] {
  const from = startOfDay(today);
  const to = addDays(from, NEEDS.boatDays);
  const lines: NeedLine[] = [];
  for (const session of data.water.sessions) {
    if (session.startsAt < from || session.startsAt >= to) continue;
    const when = `${dayLabel(session.startsAt)} ${time(session.startsAt)}`;
    const boats = data.water.boats.filter((b) => b.sessionId === session.id).sort((a, b) => a.position - b.position);
    if (boats.length === 0) {
      lines.push({ kind: "notCrewed", sessionId: session.id, name: session.title, group: null, fix: "crewBoat", key: `notCrewed:${session.id}`, aboutDay: session.startsAt, aboutKind: "water",
        text: "Not crewed yet", facts: [{ label: "When", value: when }] });
      continue;
    }
    for (const boat of boats) {
      const total = seats(boat.boatType).length;
      const filled = boat.seats.filter((s) => seats(boat.boatType).includes(s.seat)).length;
      const empty = Math.max(0, total - filled);
      const notSent = boat.sentAt === null;
      if (empty === 0 && !notSent) continue;
      const reasons = [empty > 0 ? `${empty} empty seat${empty === 1 ? "" : "s"}` : null, notSent ? "not published to the crew yet" : null].filter(Boolean).join(", ");
      lines.push({
        kind: "boatUnfinished", sessionId: session.id, boatId: boat.id, emptySeats: empty, name: boat.name || "Boat", group: null, fix: "crewBoat", key: `boatUnfinished:${boat.id}`, aboutDay: session.startsAt, aboutKind: "water",
        text: `${session.title}: ${reasons.charAt(0).toUpperCase()}${reasons.slice(1)}`,
        facts: [
          { label: "When", value: when },
          { label: "Seats filled", value: `${filled} of ${total}`, tone: empty > 0 ? "warn" : undefined },
          { label: "Published", value: notSent ? "Not published" : "Published" },
        ],
      });
    }
  }
  return lines;
}

// MARK: - Progress lines

/** The days progress is judged between: four weeks ago (the EARLIEST, so `loadRosterData` reads from it) and today. These are
 * Compare's own "4 weeks" period ends, so Needs you and Compare work out the same change. */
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

/** Every non-cox rower's change in predicted 2k split over four weeks (Compare's Improved: null unless both ends can be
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
      ...base(p), kind: "notFaster", fix: "seePieces", key: `notFaster:${p.id}`, openSince: addDays(startOfDay(today), 1 - NEEDS.weeks * 7),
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
      ...base(p), kind: "noErgPosts", fix: "addTestScore", key: `noErgPosts:${p.id}`, openSince: (lastPost && parseDay(lastPost)) || "never",
      text: "No erg posts", facts: [{ label: "Erg posts · 90 days", value: "0" }],
    });
  }
  return lines;
}

/** How the progress lines stand: still being worked out, all there, only "No erg posts" (the prediction run failed), or
 * not available (the roster couldn't be read). A failure is never "all fine". */
export type ProgressStatus = "loading" | "ready" | "noPredictions" | "failed";

export type TotalTone = "normal" | "warn" | "good";

/** One of the four totals across the top; tapping it sets the filter. */
export interface NeedTotal {
  filter: FilterId;
  label: string;
  value: string;
  sub: string;
  tone: TotalTone;
}

/** What "Getting faster" says: the tally once predictions are known, else why there is none. Without `progress` the card
 * isn't shown at all. */
export interface ProgressTotal {
  status: ProgressStatus;
  tally: { faster: number; counted: number } | null;
}

/** The four totals. "Getting faster" is shown whenever `progress` is given, with "–" and a reason until it has a number. */
export function totals(data: NeedsWeekData, lines: NeedLine[], today: Date, progress?: ProgressTotal): NeedTotal[] {
  const { audience, answered } = nextWeekAnswers(data);
  const everyone = data.members.filter((m) => audience.has(m.id));
  const said = everyone.filter((m) => answered.has(m.id)).length;
  const marks = windowMarks(data, today);
  const club = totalsOf(marks, new Set(data.members.map((m) => m.id)));
  const under = lines.filter((l) => l.kind === "comingLess").length;
  const percent = percentText(club);
  const toFinish = new Set(lines.filter((l) => l.kind === "boatUnfinished" || l.kind === "notCrewed").map((l) => l.sessionId)).size;
  const notFaster = lines.filter((l) => l.kind === "notFaster").length;
  const gettingFaster: NeedTotal[] = !progress ? [] : [{
    filter: "notImproving", label: `2k trend · ${NEEDS.weeks} wks`, tone: progress.tally && progress.tally.counted > 0 ? (notFaster > 0 ? "warn" : "good") : "normal",
    value: progress.tally ? (progress.tally.counted === 0 ? "–" : `${progress.tally.faster} of ${progress.tally.counted}`) : "–",
    sub: progress.tally
      ? (progress.tally.counted === 0 ? "No predictions to compare yet" : `Rowers at ${changeText(NEEDS.fasterBy)}/500m or better`)
      : progress.status === "loading" ? "Working out predictions…" : "Couldn’t be worked out",
  }];
  return [
    {
      filter: "notAnswered", label: "Answered next week", tone: "normal",
      value: everyone.length === 0 ? "–" : `${said} of ${everyone.length}`,
      sub: everyone.length === 0 ? "No sessions next week" : "Click to see who hasn’t",
    },
    {
      filter: "comingLess", label: `Attendance · ${NEEDS.weeks} wks`, tone: under > 0 ? "warn" : "normal",
      value: percent ?? "–",
      sub: `${under} rower${under === 1 ? "" : "s"} under ${Math.round(NEEDS.attendanceBelow * 100)}%`,
    },
    ...gettingFaster,
    {
      filter: "emptySeats", label: "Boats to finish", tone: toFinish > 0 ? "warn" : "normal",
      value: String(toFinish),
      sub: `Outing${toFinish === 1 ? "" : "s"} in the next ${NEEDS.boatDays} days`,
    },
  ];
}

export interface NextWeekPractice {
  id: string;
  time: string;
  title: string;
  available: number;
  audience: number;
  /** Fewer than half of its audience can come. */
  amber: boolean;
}

export interface NextWeekDay {
  day: Date;
  label: string;
  practices: NextWeekPractice[];
}

/** Fewer than half of an audience can come. */
export const isAmber = (available: number, audience: number): boolean => audience > 0 && available < audience * NEEDS.amberBelow;

/** Next week's seven days with each practice's time, title and how many of its audience can come. Cancelled practices
 * aren't shown. */
export function nextWeekDays(data: NeedsWeekData, today: Date): NextWeekDay[] {
  const first = addDays(weekStart(today, data.weekStartsOn), 7);
  return Array.from({ length: 7 }, (_, i) => addDays(first, i)).map((day) => ({
    day,
    label: dayLabel(day),
    practices: data.nextWeek.practices
      .filter((p) => !p.cancelled && dayText(p.startsAt) === dayText(day))
      .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
      .map((p): NextWeekPractice => {
        const c = counts(data.nextWeek.audiences[p.id] ?? new Set(), data.nextWeek.responses[p.id] ?? []);
        const audience = c.available + c.cant + c.noAnswer;
        return { id: p.id, time: time(p.startsAt), title: p.title ?? "Session", available: c.available, audience, amber: isAmber(c.available, audience) };
      }),
  }));
}

/** How many rowers are in the audience of a practice next week: the "of N" over the Next week column. */
export function squadSize(data: NeedsWeekData): number {
  return nextWeekAnswers(data).audience.size;
}
