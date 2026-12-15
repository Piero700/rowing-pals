// Reads every erg and gym session of the club with what was posted, typed and noted for it, for Sessions & results and a
// rower's page.
import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { getSupabase } from "../../lib/supabase";
import { coachesNotRowing, loadGymSessions, loadMembers, loadSquads } from "../calendar/calendarService";
import { loadNotepads, loadScoresFor } from "../notepad/notepadService";
import { piecesOfWorkout } from "../rules/notepadRules";
import { audienceText } from "../rules/workoutRules";
import { noteWriters } from "../session/sessionService";
import { useToday } from "../shared/useToday";
import type { SessionListData } from "./sessionList";
import { clubWorkouts, linkedSessions, rowingAudience, workoutAudiences } from "./workoutService";

const message = (e: unknown) => (e instanceof Error ? e.message : "");

function groupBy<T>(all: readonly T[], key: (t: T) => string): Map<string, T[]> {
  const by = new Map<string, T[]>();
  for (const t of all) {
    const list = by.get(key(t));
    if (list) list.push(t);
    else by.set(key(t), [t]);
  }
  return by;
}

async function load(db: SupabaseClient, clubId: string, today: string): Promise<SessionListData> {
  const [workouts, gyms, members, squads] = await Promise.all([clubWorkouts(db, clubId), loadGymSessions(db, clubId), loadMembers(db, clubId), loadSquads(db, clubId)]);
  const ids = workouts.map((w) => w.id);
  const [audiences, sessions, notepads, scores, coaches, writers] = await Promise.all([
    workoutAudiences(db, ids), linkedSessions(db, ids), loadNotepads(db, ids), loadScoresFor(db, ids), coachesNotRowing(db, clubId),
    // Who noted a gym session is extra: if it can't be read, the list still opens.
    noteWriters(db, gyms.map((g) => g.id)).catch(() => new Map<string, string>()),
  ]);
  const squadNames = Object.fromEntries(squads.map((s) => [s.id, s.name]));
  const names = Object.fromEntries(members.map((m) => [m.id, m.displayName]));
  const pageOf = new Map(notepads.map((p) => [p.workoutId, p]));
  const sessionsOf = groupBy(sessions, (s) => s.workoutId ?? "");
  const scoresOf = groupBy(scores, (s) => s.workoutId);
  const audienceOf = new Map(workouts.map((w) => [w.id, rowingAudience(
    w, audiences.get(w.id) ?? new Set(), coaches, [...(sessionsOf.get(w.id) ?? []), ...(scoresOf.get(w.id) ?? [])].map((x) => x.userId),
  )]));
  const rowing = new Set([...audienceOf.values()].flatMap((a) => [...a]));
  return {
    today, squads, rowers: members.filter((m) => !coaches.has(m.id) || rowing.has(m.id)).map((m) => ({ id: m.id, name: m.displayName })),
    ergs: workouts.map((workout) => {
      const notepad = pageOf.get(workout.id) ?? null;
      const mine = scoresOf.get(workout.id) ?? [];
      // Putting the ergs in order isn't noting anything.
      const wrote = notepad !== null && (notepad.notes.trim() !== "" || notepad.blocks.length > 0) ? [notepad.updatedBy] : [];
      return {
        // The row says Test itself.
        who: audienceText({ ...workout, testKey: undefined }, squadNames, names),
        notedBy: [...new Set([...mine.map((s) => s.updatedBy), ...wrote].filter((id): id is string => typeof id === "string"))],
        source: {
          workout, pieces: piecesOfWorkout(workout), audience: audienceOf.get(workout.id)!,
          sessions: sessionsOf.get(workout.id) ?? [], notepad, scores: mine,
        },
      };
    }),
    gyms: gyms.map((practice) => {
      const by = writers.get(practice.id);
      return {
        practice, notedBy: by ? [by] : [],
        who: practice.squadIds.length === 0 ? "Whole club" : practice.squadIds.map((id) => squadNames[id]).filter(Boolean).sort().join(", "),
      };
    }),
  };
}

/** Only the latest read applies; what shows stays while a newer one is on its way. `version` changing reads again. */
export function useSessionList(clubId: string, o: { client?: SupabaseClient; now?: Date; version?: string } = {}) {
  const { client, now, version = "" } = o;
  const today = useToday(now);
  const [loaded, setLoaded] = useState<{ clubId: string; value: SessionListData } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let current = true;
    Promise.resolve().then(() => load(client ?? getSupabase(), clubId, today)).then(
      (value) => {
        if (!current) return;
        setLoaded({ clubId, value });
        setError(null);
      },
      (e) => current && setError(message(e)),
    );
    return () => {
      current = false;
    };
  }, [client, clubId, today, version, tries]);
  return { data: loaded?.clubId === clubId ? loaded.value : null, error, retry: () => setTries((n) => n + 1) };
}
