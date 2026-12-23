import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { addDays, weekStart } from "@web/coach/rules/calendarRules";
import type { Practice, PracticeAnswer } from "@web/coach/rules/calendarTypes";
import { saveErrorMessage } from "@web/week/saveErrorMessage";
import { MovedError, respond } from "@web/week/weekService";
import { usePostEvents } from "@/lib/postEvents";
import { waterScope } from "@/lib/prefs";
import { getSupabase } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import { answerEvent, loadCalendar, type Answered, type CalendarEvent } from "./calendarService";
import { noteFor, stillToAnswer } from "./month";

const monthOf = (day: Date) => new Date(day.getFullYear(), day.getMonth(), 1);
const midnight = (day: Date) => new Date(day.getFullYear(), day.getMonth(), day.getDate());

/** The month on show, the day picked in it, and the rower's answers. An answer shows at once, and goes back if it can't be saved. */
export function useCalendar() {
  const [selected, setSelected] = useState(() => midnight(new Date()));
  const [month, setMonth] = useState(() => monthOf(new Date()));
  const [scope] = waterScope.use();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `scope` is read inside loadCalendar
  const { data, error, reload } = useLoad(useCallback(() => loadCalendar(month), [month, scope]));
  const [edits, setEdits] = useState<Record<string, Answered | null>>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const saving = useRef(new Map<string, { turn: number; done: Promise<Answered | null> }>());
  usePostEvents((event) => {
    if (event.kind === "calendarChanged" || event.kind === "clubChanged") void reload();
  });
  // Fresh answers from the server replace the ones made here, except any still on their way.
  useEffect(() => setEdits((held) => Object.fromEntries(Object.entries(held).filter(([id]) => saving.current.has(id)))), [data]);

  const answers = useMemo(() => {
    const all = { ...data?.answers };
    for (const [id, answer] of Object.entries(edits)) {
      if (answer) all[id] = answer;
      else delete all[id];
    }
    return all;
  }, [data, edits]);
  const startsOn = data?.startsOn ?? "monday";

  /** Saves one thing at a time for each session, so tapping Available then Can’t quickly ends on Can’t. */
  const save = (ids: string[], answer: PracticeAnswer, send: (id: string, reason: string | null) => Promise<void>) => {
    setSaveError(null);
    const given = Object.fromEntries(ids.map((id) => [id, { answer, reason: noteFor(answers[id], answer) }]));
    setEdits((held) => ({ ...held, ...given }));
    for (const id of ids) {
      const before = answers[id] ?? null;
      const ahead = saving.current.get(id);
      const turn = (ahead?.turn ?? 0) + 1;
      const isLast = () => saving.current.get(id)?.turn === turn;
      const done = (async () => {
        const stands = ahead ? await ahead.done : before;
        try {
          await send(id, given[id].reason);
          return given[id];
        } catch (e) {
          if (isLast()) setEdits((held) => ({ ...held, [id]: stands }));
          setSaveError(e instanceof MovedError ? "A session has changed since you answered, so your answer wasn’t saved. If it has moved, answer again on its new day." : saveErrorMessage(e));
          if (e instanceof MovedError) void reload();
          return stands;
        } finally {
          if (isLast()) saving.current.delete(id);
        }
      })();
      saving.current.set(id, { turn, done });
    }
  };
  const answerPractices = (practices: Practice[], answer: PracticeAnswer) => {
    const starts = new Map(practices.map((practice) => [practice.id, practice.startsAt]));
    return save(practices.map((practice) => practice.id), answer, (id, reason) => respond(getSupabase(), id, answer, reason ?? undefined, starts.get(id) ?? new Date()));
  };

  const select = (day: Date) => {
    setSelected(midnight(day));
    setMonth((held) => (monthOf(day).getTime() === held.getTime() ? held : monthOf(day)));
  };
  const now = new Date();
  return {
    data, error, reload, saveError, answers, month, selected, startsOn, select,
    openWeek: weekStart(selected, startsOn),
    isAway: weekStart(selected, startsOn).getTime() !== weekStart(now, startsOn).getTime(),
    dismissError: () => setSaveError(null),
    goToToday: () => select(new Date()),
    /** The month before or after opens this week if it's in it, else the week of the 1st. */
    moveMonth: (by: number) => {
      const moved = new Date(month.getFullYear(), month.getMonth() + by, 1);
      const today = new Date();
      select(monthOf(today).getTime() === moved.getTime() ? today : moved);
    },
    /** Whether what's on this day has been loaded yet. */
    knows: (day: Date) => data !== null && day >= data.from && addDays(day, 1) <= data.to,
    banner: data ? stillToAnswer(data, answers, now) : null,
    answer: (practice: Practice, answer: PracticeAnswer) => answerPractices([practice], answer),
    answerRest: () => (data ? answerPractices(stillToAnswer(data, answers, new Date()).rest, "going") : undefined),
    answerEvent: (event: CalendarEvent, answer: PracticeAnswer) => save([event.id], answer, (id, reason) => answerEvent(id, answer, reason)),
  };
}
export type Calendar = ReturnType<typeof useCalendar>;
