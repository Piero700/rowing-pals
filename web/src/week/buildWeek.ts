import { canCheckIn, dayHeading, groupByLocalDay, timeText } from "../rules/calendar";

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
  workouts?: WeekWorkout[];
  water?: WeekWater[];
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
    }
  | { kind: "event"; event: WeekEvent; answer: EventAnswer | null; reason: string | null }
  | { kind: "workout"; workout: WeekWorkout }
  | { kind: "water"; water: WeekWater };

const pad = (n: number) => String(n).padStart(2, "0");
const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseDay = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};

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
  const ownerOpen = (w: WeekWater) => w.practiceId !== null && data.practices.some((p) => p.id === w.practiceId && !p.cancelled);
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
        boats: practice.cancelled
          ? []
          : allWater.filter((w) => w.practiceId === practice.id).sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime()),
      };
      return { item, start: practice.startsAt };
    });

  const inPractice = (start: Date) =>
    data.practices.some((p) => !p.cancelled && start >= p.startsAt && start < p.endsAt);
  const workouts = (data.workouts ?? [])
    .filter((w) => w.day >= fromKey && w.day <= lastKey)
    .filter((w) => !(w.startsAt && inPractice(w.startsAt)))
    .map((workout) => ({ item: { kind: "workout", workout } as WeekItem, start: workout.startsAt ?? parseDay(workout.day) }));
  const water = allWater
    .filter((w) => w.startsAt >= data.from && w.startsAt < data.to && !ownerOpen(w))
    .map((session) => ({ item: { kind: "water", water: session } as WeekItem, start: session.startsAt }));
  const timed = [...practices, ...workouts, ...water].sort((a, b) => a.start.getTime() - b.start.getTime());

  return groupByLocalDay([...events, ...timed], (e) => e.start)
    .sort((a, b) => (a.day < b.day ? -1 : 1))
    .map((g) => ({ day: g.day, heading: dayHeading(parseDay(g.day)), items: g.items.map((e) => e.item) }));
}
