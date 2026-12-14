// Port of NotebookViewModel (CoachNotebook, decision 96, NP4): one page per past workout that has a notepad, any scores or
// a rower's post, oldest first and opening on the newest, filtered by squad; and one rower's line across them, which also
// takes in today's workouts. Against target uses each rower's target from today's showable prediction, as on the iPhone.
import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useMemo, useState } from "react";
import { getSupabase } from "../../lib/supabase";
import { splitOf } from "../compare/compareRules";
import { loadRosterData, type RosterData } from "../predictions/rosterData";
import { defaultRunner, usePredictions, type PredictionRunner } from "../predictions/usePredictions";
import { parseDay } from "../rules/calendarRules";
import * as notebook from "../rules/notebookRules";
import type { NotebookPage, NotebookSource } from "../rules/notebookRules";
import { piecesOfWorkout, shortName } from "../rules/notepadRules";
import { section, targetSplitMs, zone } from "../rules/workoutRules";
import { useToday } from "../shared/useToday";
import { clubWorkouts, linkedSessions, workoutAudiences } from "../workouts/workoutService";
import { loadNotepads, loadScoresFor } from "./notepadService";

interface Loaded {
  key: string;
  past: NotebookSource[];
  today: NotebookSource[];
  roster: RosterData;
}

const message = (e: unknown) => (e instanceof Error ? e.message : "");
const byDate = (a: NotebookSource, b: NotebookSource) => {
  const x = `${a.workout.workoutDate} ${a.workout.startTime ?? ""}`, y = `${b.workout.workoutDate} ${b.workout.startTime ?? ""}`;
  return x < y ? -1 : x > y ? 1 : 0;
};

export function useNotebook(clubId: string, o: { client?: SupabaseClient; now?: Date; runner?: PredictionRunner } = {}) {
  const { client, now, runner = defaultRunner } = o;
  const today = useToday(now);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const key = `${clubId}|${today}`;

  // Only the latest load applies: an answer for another club or day, or an earlier try, is dropped.
  useEffect(() => {
    let current = true;
    setError(null);
    (async () => {
      try {
        const db = client ?? getSupabase();
        const workouts = (await clubWorkouts(db, clubId)).filter((w) => section(w, today) !== "upcoming");
        const ids = workouts.map((w) => w.id);
        const [audiences, sessions, notepads, scores, roster] = await Promise.all([
          workoutAudiences(db, ids), linkedSessions(db, ids), loadNotepads(db, ids), loadScoresFor(db, ids),
          loadRosterData(db, clubId, parseDay(today) ?? new Date()),
        ]);
        if (!current) return;
        const pageOf = new Map(notepads.map((p) => [p.workoutId, p]));
        const all = workouts.map((workout): NotebookSource => ({
          workout, pieces: piecesOfWorkout(workout), audience: audiences.get(workout.id) ?? new Set(),
          sessions: sessions.filter((s) => s.workoutId === workout.id), notepad: pageOf.get(workout.id) ?? null,
          scores: scores.filter((s) => s.workoutId === workout.id),
        }));
        setLoaded({
          key,
          past: all.filter((s) => section(s.workout, today) === "past" && notebook.hasPage(s)).sort(byDate),
          today: all.filter((s) => section(s.workout, today) === "today").sort(byDate),
          roster,
        });
      } catch (e) {
        if (current) setError(`Couldn’t load the notebook. ${message(e)}`.trim());
      }
    })();
    return () => {
      current = false;
    };
  }, [clubId, client, today, tries, key]);

  const fresh = loaded !== null && loaded.key === key ? loaded : null;
  const asOfs = useMemo(() => [parseDay(today) ?? new Date()], [today]);
  const { predictions, error: predictionError, settledFor } = usePredictions(fresh?.roster ?? null, asOfs, runner);
  const targetsReady = fresh !== null && settledFor === fresh.roster;

  const rowers = useMemo(() => (fresh?.roster.profiles ?? []).map((p) => ({ id: p.id, name: shortName(p.display_name) })), [fresh]);
  const fullNames = useMemo(() => new Map((fresh?.roster.profiles ?? []).map((p) => [p.id, p.display_name])), [fresh]);
  const squads = fresh?.roster.squads ?? [];

  /** Builds the pages for a squad (null: every squad). A squad's pages are the workouts any of its rowers were in. */
  function build(sources: NotebookSource[], squadId: string | null): NotebookPage[] {
    const members = squadId === null ? null : new Set(squads.find((s) => s.id === squadId)?.memberIds ?? []);
    return sources.flatMap((source) => {
      if (members && ![...source.audience].some((id) => members.has(id))) return [];
      const zoneName = zone(source.workout);
      return [notebook.page(source, rowers, members, (rowerId, piece) => {
        if (!targetsReady) return null;
        const twoK = splitOf(predictions.get(rowerId)?.get(today) ?? null);
        return targetSplitMs(piece, zoneName, twoK);
      })];
    });
  }

  return {
    loading: fresh === null && error === null,
    error, retry: () => setTries((n) => n + 1),
    targetsReady, predictionError,
    squads, fullNames,
    pages: (squadId: string | null) => (fresh ? build(fresh.past, squadId) : []),
    /** The rower's line on every page they're in, newest first, today's workouts too. */
    lines: (rowerId: string) => {
      if (!fresh) return [];
      const todays = build(fresh.today, null);
      return notebook.lines(rowerId, [...build(fresh.past, null), ...todays], new Set(todays.map((p) => p.workout.id)));
    },
    squadNames: (rowerId: string) => {
      const names = squads.filter((s) => s.memberIds.includes(rowerId)).map((s) => s.name);
      return names.length === 0 ? "No squad" : names.join(", ");
    },
  };
}
