import { canCheckIn, dayHeading, groupByLocalDay, timeText } from "../rules/calendar";
import { dayText as dayKey, dayDate as parseDay } from "../coach/rules/calendarRules";
import type { WeekAnnouncement } from "./liveAnnouncements";
import type { Coming } from "./coming";
import { sessions as boatsFor, standalone, startsInside } from "../coach/rules/practiceFold";

export type PracticeAnswer = "going" | "cant";
export type EventAnswer = "yes" | "no";

export interface WeekPractice {
  id: string;
  title: string | null;
  place: string | null;
  startsAt: Date;
  endsAt: Date;
  cancelled: boolean;
}

export interface WeekEvent {
  id: string;
  name: string;
  /** "YYYY-MM-DD" local days. */
  firstDay: string;
  lastDay: string;
  place: string | null;
  note: string | null;
  asksAvailability: boolean;
  /** A race: it has its own page (getting there, entry fee) once decision 137 is in the database. */
  isRace?: boolean;
}

/** A workout the coach set for the rower (as the app's Calendar: "Workout: …", "From your coach"). */
export interface WeekWorkout {
  id: string;
  title: string;
  /** "YYYY-MM-DD" local day. */
  day: string;
  /** Its start, when the coach gave a time. */
  startsAt: Date | null;
}

/** A water session (as the app's Calendar): times, title, and the rower's boat and seat or how many boats. */
export interface WeekWater {
  id: string;
  title: string;
  startsAt: Date;
  endsAt: Date;
  /** The practice it was planned for: shown inside that practice while it's open (decision 123). */
  practiceId: string | null;
  detail: string;
  /** The other boats going out, for a cox (decision 131). */
  others?: string | null;
}

export interface MyPracticeRow {
  answer: PracticeAnswer | null;
  reason: string | null;
  checkedInAt: Date | null;
}

export interface MyEventRow {
  answer: EventAnswer | null;
  reason: string | null;
}

export interface WeekData {
  /** Local midnight of the first day shown, and the exclusive end. */
  from: Date;
  to: Date;
  practices: WeekPractice[];
  events: WeekEvent[];
  myAnswers: Record<string, MyPracticeRow>;
  myEventAnswers: Record<string, MyEventRow>;
  /** A coach asking for a crew, by session: the question as they read it (decision 131). */
  crewQuestions?: Record<string, string>;
  workouts?: WeekWorkout[];
  water?: WeekWater[];
  /** Coaches' notices still up, newest first. */
  announcements?: WeekAnnouncement[];
  /** Races after next week that ask, soonest first. Their answers are in `myEventAnswers`. */
  comingUp?: WeekEvent[];
  /** Who is coming, by session. */
  coming?: Record<string, Coming>;
  /** Whether the database keeps a note with Available and Yes. */
  keepsNotes?: boolean;
}

export type WeekItem =
  | {
      kind: "practice";
      practice: WeekPractice;
      answer: PracticeAnswer | null;
      reason: string | null;
      checkInOpen: boolean;
      checkedInText: string | null;
      /** Boats planned for this practice, shown inside it (decision 123). */
      boats: WeekWater[];
      crewQuestion: string | null;
      coming: Coming | null;
    }
  | { kind: "event"; event: WeekEvent; answer: EventAnswer | null; reason: string | null }
  | { kind: "workout"; workout: WeekWorkout }
  | { kind: "water"; water: WeekWater };

/** One entry per day that has something on, in date order; events (all day) first, then practices,
 * workouts set on their own and water sessions by time. A workout timed inside a practice belongs to
 * it and isn't listed again, as in the app; so does a water session planned for an open practice
 * (decision 123), which goes in that practice's `boats`. */
export function buildWeek(data: WeekData, now: Date): { day: string; heading: string; items: WeekItem[] }[] {
  const fromKey = dayKey(data.from);
  const lastKey = dayKey(new Date(data.to.getFullYear(), data.to.getMonth(), data.to.getDate() - 1));

  const events: { item: WeekItem; start: Date }[] = [];
  for (const event of data.events) {
    if (event.lastDay < fromKey || event.firstDay > lastKey) continue;
    const shownOn = event.firstDay < fromKey ? fromKey : event.firstDay;
    const mine = data.myEventAnswers[event.id];
    events.push({
      start: parseDay(shownOn),
      item: { kind: "event", event, answer: mine?.answer ?? null, reason: mine?.reason ?? null },
    });
  }

  const allWater = data.water ?? [];
  const practices = [...data.practices]
    .filter((p) => p.startsAt >= data.from && p.startsAt < data.to)
    .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
    .map((practice) => {
      const mine = data.myAnswers[practice.id];
      const item: WeekItem = {
        kind: "practice",
        practice,
        answer: mine?.answer ?? null,
        reason: mine?.reason ?? null,
        checkInOpen: canCheckIn(practice, now) && !mine?.checkedInAt,
        checkedInText: mine?.checkedInAt ? `Checked in ${timeText(mine.checkedInAt)}` : null,
        boats: boatsFor(practice, allWater),
        crewQuestion: data.crewQuestions?.[practice.id] ?? null,
        coming: data.coming?.[practice.id] ?? null,
      };
      return { item, start: practice.startsAt };
    });

  const inPractice = (start: Date) =>
    data.practices.some((p) => !p.cancelled && startsInside(p, start));
  const workouts = (data.workouts ?? [])
    .filter((w) => w.day >= fromKey && w.day <= lastKey)
    .filter((w) => !(w.startsAt && inPractice(w.startsAt)))
    .map((workout) => ({ item: { kind: "workout", workout } as WeekItem, start: workout.startsAt ?? parseDay(workout.day) }));
  const water = standalone(allWater, data.practices)
    .filter((w) => w.startsAt >= data.from && w.startsAt < data.to)
    .map((session) => ({ item: { kind: "water", water: session } as WeekItem, start: session.startsAt }));
  const timed = [...practices, ...workouts, ...water].sort((a, b) => a.start.getTime() - b.start.getTime());

  return groupByLocalDay([...events, ...timed], (e) => e.start)
    .sort((a, b) => (a.day < b.day ? -1 : 1))
    .map((g) => ({ day: g.day, heading: dayHeading(parseDay(g.day)), items: g.items.map((e) => e.item) }));
}
