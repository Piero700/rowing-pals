import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useState } from "react";
import { getSupabase } from "../../lib/supabase";
import { boatsOfSessions, type SessionBoat } from "../boats/boatService";
import { loadMarksFor, loadMembers, loadMonth } from "../calendar/calendarService";
import type { MonthData } from "../calendar/calendarTypes";
import { dayText } from "../rules/calendarRules";
import type { AttendanceMark, ClubMember } from "../rules/calendarTypes";
import { statuses } from "../rules/workoutRules";
import { clubWorkouts, linkedSessions, workoutAudiences } from "../workouts/workoutService";
import { lastWindow, mergeMonths, monthsToLoad, nextWindow, type OverviewWorkout } from "./clubOverview";

/** One read of the overview: loading, failed with a message, or ready. Each card has its own, so one failure never blanks the page. */
export type Source<T> = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; value: T };

const message = (e: unknown) => (e instanceof Error ? e.message : "");

/** Runs `load` when `enabled`, and again on `retry`; only the answer to the latest request applies. */
function useSource<T>(load: () => Promise<T>, enabled: boolean, key: string): [Source<T>, () => void] {
  const [source, setSource] = useState<Source<T>>({ status: "loading" });
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (!enabled) {
      setSource({ status: "loading" });
      return;
    }
    let current = true;
    setSource({ status: "loading" });
    load().then(
      (value) => current && setSource({ status: "ready", value }),
      (e) => current && setSource({ status: "error", message: message(e) }),
    );
    return () => {
      current = false;
    };
    // `key` carries what `load` reads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, key, tries]);
  return [source, useCallback(() => setTries((n) => n + 1), [])];
}

export interface OverviewData {
  month: Source<MonthData>;
  boats: Source<SessionBoat[]>;
  marks: Source<AttendanceMark[]>;
  workouts: Source<OverviewWorkout[]>;
  members: Source<ClubMember[]>;
  retry: { month: () => void; boats: () => void; marks: () => void; workouts: () => void; members: () => void };
}

/** What the four cards read, as separate sources: the two windows' months (merged when they straddle a month end), the
 * next 7 days' boats, the last 7 days' register marks, the last 7 days' workouts and the club's rowers. */
export function useOverviewData(clubId: string, today: Date, client?: SupabaseClient): OverviewData {
  const day = dayText(today);
  const [month, retryMonth] = useSource(async () => {
    const db = client ?? getSupabase();
    const loaded = await Promise.all(monthsToLoad(today).map((m) => loadMonth(db, clubId, m)));
    return loaded.reduce((a, b) => mergeMonths(a, b));
  }, true, `${clubId}:${day}`);
  const monthValue = month.status === "ready" ? month.value : null;

  // The boats and marks wait for the month (they ask about its practices); a month that failed is that card's own message.
  const [boats, retryBoats] = useSource(async () => {
    const w = nextWindow(today);
    const ids = new Set((monthValue?.practices ?? []).filter((p) => !p.cancelled && p.startsAt >= w.from && p.startsAt < w.to).map((p) => p.id));
    const sessions = (monthValue?.waterSessions ?? []).filter((s) => s.practiceId !== null && ids.has(s.practiceId));
    return boatsOfSessions(client ?? getSupabase(), sessions.map((s) => s.id));
  }, monthValue !== null, `${clubId}:${day}:${monthValue ? "m" : ""}`);
  const [marks, retryMarks] = useSource(async () => {
    const w = lastWindow(today);
    const ids = (monthValue?.practices ?? []).filter((p) => !p.cancelled && p.startsAt >= w.from && p.startsAt < w.to).map((p) => p.id);
    return loadMarksFor(client ?? getSupabase(), ids);
  }, monthValue !== null, `${clubId}:${day}:${monthValue ? "m" : ""}`);

  const [workouts, retryWorkouts] = useSource(async () => {
    const db = client ?? getSupabase();
    const from = dayText(lastWindow(today).from);
    const to = dayText(today);
    const recent = (await clubWorkouts(db, clubId)).filter((w) => w.workoutDate >= from && w.workoutDate < to);
    const ids = recent.map((w) => w.id);
    const [audiences, sessions] = await Promise.all([workoutAudiences(db, ids), linkedSessions(db, ids)]);
    return recent.map((w): OverviewWorkout => {
      const audience = audiences.get(w.id) ?? new Set<string>();
      return { id: w.id, workoutDate: w.workoutDate, audience, statuses: statuses(w, audience, sessions, day) };
    });
  }, true, `${clubId}:${day}`);

  const [members, retryMembers] = useSource(() => loadMembers(client ?? getSupabase(), clubId), true, clubId);
  return { month, boats, marks, workouts, members, retry: { month: retryMonth, boats: retryBoats, marks: retryMarks, workouts: retryWorkouts, members: retryMembers } };
}

