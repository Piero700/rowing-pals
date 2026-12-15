// Sessions & results (decision 130): erg and gym sessions as one list, Coming up and Past, with the squad's average, how far
// off target it was and who noted it; or one rower's own numbers, which the Notebook's pages used to show. Pure.
import { metresText } from "../../lib/format";
import * as nb from "../rules/notebookRules";
import type { NotebookLine, NotebookPage, NotebookRower, NotebookSource } from "../rules/notebookRules";
import type { CoachWorkout, Practice, WorkoutPiece } from "../rules/calendarTypes";
import { dayText } from "../rules/calendarRules";
import { section, splitTenthsText } from "../rules/workoutRules";

/** What was read: everything the list and its filters need, worked out per filter without reading again. */
export interface SessionListData {
  today: string;
  ergs: { source: NotebookSource; who: string; notedBy: string[] }[];
  gyms: { practice: Practice; who: string; notedBy: string[] }[];
  rowers: NotebookRower[];
  squads: { id: string; name: string; memberIds: string[] }[];
}

export interface SessionRow {
  id: string;
  kind: "erg" | "gym";
  title: string;
  when: string;
  who: string;
  isTest: boolean;
  isToday: boolean;
  past: boolean;
  /** Coaches' ids. */
  notedBy: string[];
  /** Null for a gym session, which has no results. */
  done: { count: number; of: number } | null;
  /** The squad's average split, or a test's average time or metres. */
  average: string | null;
  deltaMs: number | null;
  /** One rower's own line, with `rowerId`. */
  line: NotebookLine | null;
  workout: CoachWorkout | null;
  practice: Practice | null;
}

type Target = (workout: CoachWorkout, rowerId: string, piece: WorkoutPiece) => number | null;

const byWhen = (a: SessionRow, b: SessionRow) => a.when.localeCompare(b.when) || a.title.localeCompare(b.title);

/** A test's result: its time, or its metres for a timed one. Otherwise the average split. */
export function averageText(page: NotebookPage, o: { splitMs: number | null; timeMs: number | null; metres: number | null }): string | null {
  if (nb.isTestPage(page)) {
    if (page.reps[0]?.kind === "time") return o.metres === null ? null : metresText(o.metres);
    if (o.timeMs !== null) return splitTenthsText(o.timeMs);
  }
  return o.splitMs === null ? null : splitTenthsText(o.splitMs);
}

/** The rows for these filters (null: everyone), each section in the order it's shown: soonest first, then newest first. */
export function sessionRows(data: SessionListData, o: { squadId: string | null; rowerId: string | null; target: Target }): { coming: SessionRow[]; past: SessionRow[] } {
  const squad = o.squadId === null ? null : new Set(data.squads.find((s) => s.id === o.squadId)?.memberIds ?? []);
  const rowersSquads = o.rowerId === null ? null : new Set(data.squads.filter((s) => s.memberIds.includes(o.rowerId!)).map((s) => s.id));

  const ergs = data.ergs.flatMap(({ source, who, notedBy }): SessionRow[] => {
    if (o.rowerId !== null && !source.audience.has(o.rowerId)) return [];
    if (squad && ![...source.audience].some((id) => squad.has(id))) return [];
    const { workout } = source;
    const page = nb.page(source, data.rowers, squad, (id, piece) => o.target(workout, id, piece));
    const past = section(workout, data.today) === "past";
    const row = o.rowerId === null ? null : page.rows.find((r) => r.rowerId === o.rowerId) ?? null;
    const isTest = nb.isTestPage(page);
    return [{
      id: workout.id, kind: "erg", title: workout.title, when: `${workout.workoutDate} ${workout.startTime ?? ""}`, who, notedBy, past,
      isToday: workout.workoutDate === data.today, isTest: workout.testKey != null,
      done: { count: page.rows.filter((r) => nb.statusOf(page, r, past).kind === "done").length, of: page.rows.length },
      average: row
        ? averageText(page, { splitMs: nb.rowAverage(row), timeMs: row.timeMs, metres: row.metres })
        : averageText(page, { splitMs: nb.squadAverage(page), timeMs: nb.squadTime(page), metres: nb.squadMetres(page) }),
      deltaMs: isTest ? null : row ? nb.rowAverageDelta(row) : nb.squadAverageDelta(page),
      line: row && { page, row, isToday: workout.workoutDate === data.today }, workout, practice: null,
    }];
  });
  const gyms = data.gyms.flatMap(({ practice, who, notedBy }): SessionRow[] => {
    const isFor = (ids: ReadonlySet<string>) => practice.squadIds.length === 0 || practice.squadIds.some((id) => ids.has(id));
    if (o.squadId !== null && !isFor(new Set([o.squadId]))) return [];
    if (rowersSquads && !isFor(rowersSquads)) return [];
    const day = dayText(practice.startsAt);
    return [{
      id: practice.id, kind: "gym", title: practice.title ?? "Gym session", when: `${day} ${practice.startsAt.toTimeString().slice(0, 5)}`, who, notedBy,
      past: day < data.today, isToday: day === data.today, isTest: false, done: null, average: null, deltaMs: null, line: null, workout: null, practice,
    }];
  });
  const all = [...ergs, ...gyms].sort(byWhen);
  return { coming: all.filter((r) => !r.past), past: all.filter((r) => r.past).reverse() };
}

/** A rower's lines on the erg sessions so far that have anything in them, newest first; today's too. */
export function rowerLines(data: SessionListData | null, rowerId: string, target: Target = () => null): NotebookLine[] {
  if (!data) return [];
  const rower = data.rowers.find((r) => r.id === rowerId);
  if (!rower) return [];
  const inIt = data.ergs.map((e) => e.source).filter((s) => {
    const when = section(s.workout, data.today);
    return s.audience.has(rowerId) && (when === "today" || (when === "past" && nb.hasPage(s)));
  });
  const today = new Set(inIt.filter((s) => s.workout.workoutDate === data.today).map((s) => s.workout.id));
  return nb.lines(rowerId, inIt.map((s) => nb.page(s, [rower], null, (id, piece) => target(s.workout, id, piece))), today);
}
