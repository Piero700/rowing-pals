// Port of CoachWorkoutsView and WorkoutsViewModel (decisions 39, 52, 60, 67): the workouts the club's coaches have set,
// Today, Upcoming and Past, each with how many of its rowers have done it. Open notepad sits on today's, Notebook beside
// Past. On a laptop the list is on the left and the open workout, or the editor, on the right (the Duo's layout, decision
// 118); on a narrow window the open one takes over.
import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Link, matchPath, Navigate, useLocation, useNavigate } from "react-router-dom";
import { getSupabase } from "../../lib/supabase";
import { links } from "../calendar/calendarLinks";
import { parseDay } from "../rules/calendarRules";
import { loadMembers, loadSquads } from "../calendar/calendarService";
import { SeriesChoice } from "../calendar/SeriesChoice";
import { audienceText, section, statuses } from "../rules/workoutRules";
import { SplitView } from "../shell/SplitView";
import { Breadcrumb } from "../shared/Breadcrumb";
import { useToday } from "../shared/useToday";
import { useWide } from "../shell/useWide";
import { useVersion } from "../version/VersionContext";
import { LandSessionEditor } from "./LandSessionEditor";
import { WorkoutCard, type WorkoutItem } from "./WorkoutCard";
import { ResultsPage } from "./ResultsPage";
import { clubWorkouts, deleteWorkout, linkedSessions, workoutAudiences } from "./workoutService";

type Open = { kind: "none" } | { kind: "new" } | { kind: "edit"; id: string } | { kind: "results"; id: string };

function openFor(pathname: string): Open | null {
  if (pathname === "/workouts" || pathname === "/workouts/") return { kind: "none" };
  if (matchPath("/workouts/new", pathname)) return { kind: "new" };
  const edit = matchPath("/workouts/:id/edit", pathname);
  if (edit) return { kind: "edit", id: edit.params.id! };
  const results = matchPath("/workouts/:id", pathname);
  return results ? { kind: "results", id: results.params.id! } : null;
}

interface Sections {
  today: WorkoutItem[];
  upcoming: WorkoutItem[];
  past: WorkoutItem[];
}

const whenKey = (i: WorkoutItem) => `${i.workout.workoutDate} ${i.workout.startTime ?? ""}`;

const message = (e: unknown) => (e instanceof Error ? e.message : "");

export function WorkoutsPage({ clubId, clubName = null, client, now }: { clubId: string; clubName?: string | null; client?: SupabaseClient; now?: Date }) {
  const location = useLocation();
  const navigate = useNavigate();
  const wide = useWide();
  const isNew = useVersion().version === "new";
  const found = openFor(location.pathname);

  const [data, setData] = useState<Sections | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloads, setReloads] = useState(0);
  const [asking, setAsking] = useState<WorkoutItem | null>(null);
  const [busy, setBusy] = useState(false);

  const todayText = useToday(now);

  // Only the latest load applies; the page keeps what it shows while a newer one is on its way.
  useEffect(() => {
    let current = true;
    (async () => {
      try {
        const db = client ?? getSupabase();
        const workouts = await clubWorkouts(db, clubId);
        const ids = workouts.map((w) => w.id);
        const [audiences, sessions, squads, members] = await Promise.all([
          workoutAudiences(db, ids), linkedSessions(db, ids), loadSquads(db, clubId), loadMembers(db, clubId),
        ]);
        if (!current) return;
        const squadNames = Object.fromEntries(squads.map((s) => [s.id, s.name]));
        const names = Object.fromEntries(members.map((m) => [m.id, m.displayName]));
        const today = todayText;
        const items = workouts.map((workout): WorkoutItem => {
          const audience = audiences.get(workout.id) ?? new Set<string>();
          const marks = statuses(workout, audience, sessions, today);
          return {
            workout, audienceText: audienceText(workout, squadNames, names),
            done: [...marks.values()].filter((s) => s.kind === "done").length, total: audience.size,
          };
        });
        const inSection = (name: "today" | "upcoming" | "past") => items.filter((i) => section(i.workout, today) === name);
        setData({
          today: inSection("today").sort((a, b) => (a.workout.startTime ?? "").localeCompare(b.workout.startTime ?? "")),
          upcoming: inSection("upcoming").sort((a, b) => whenKey(a).localeCompare(whenKey(b))),
          past: inSection("past").sort((a, b) => whenKey(b).localeCompare(whenKey(a))),
        });
        setError(null);
      } catch (e) {
        if (current) setError(`Couldn’t load workouts. ${message(e)}`.trim());
      }
    })();
    return () => {
      current = false;
    };
    // The list reads again when the open page changes (a workout set, edited or deleted), and when it says so.
  }, [clubId, client, todayText, location.pathname, reloads]);

  const onChanged = useMemo(() => () => setReloads((n) => n + 1), []);
  if (found === null) return <Navigate to={links.workouts} replace />;

  const all = data ? [...data.today, ...data.upcoming, ...data.past] : [];
  // Wide, with nothing open: the first workout beside the list (as the Duo does).
  const open: Open = found.kind === "none" && wide && all[0] ? { kind: "results", id: all[0].workout.id } : found;
  const openId = open.kind === "results" || open.kind === "edit" ? open.id : null;

  async function remove(item: WorkoutItem) {
    setAsking(null);
    setBusy(true);
    try {
      await deleteWorkout(client ?? getSupabase(), item.workout.id);
      if (openId === item.workout.id) navigate(links.workouts);
      onChanged();
      setError(null);
    } catch (e) {
      setError(`Couldn’t delete the workout. ${message(e)}`.trim());
    } finally {
      setBusy(false);
    }
  }

  const card = (item: WorkoutItem, isToday: boolean) => (
    <WorkoutCard key={item.workout.id} item={item} isToday={isToday} selected={openId === item.workout.id} disabled={busy}
      onDelete={() => setAsking(item)} />
  );

  const list: ReactNode = (
    <div className="wk-list">
      {error && <p className="form-error" role="alert">{error}</p>}
      {data === null && !error && <p className="form-notice" aria-busy="true">Loading…</p>}
      {data === null && error && <button type="button" className="cal-pill-button" onClick={onChanged}>Try again</button>}
      {data && all.length === 0 && (
        <p className="form-notice">No workouts yet. Press New land session to set one: the rowers it’s for are told, and see it on the day.</p>
      )}
      {data && data.today.length > 0 && (
        <>
          <div className="bt-section"><h2 className="pe-heading">Today</h2></div>
          {data.today.map((i) => card(i, true))}
        </>
      )}
      {data && data.upcoming.length > 0 && (
        <>
          <div className="bt-section"><h2 className="pe-heading">Upcoming</h2></div>
          {data.upcoming.map((i) => card(i, false))}
        </>
      )}
      {data && data.past.length > 0 && (
        <>
          <div className="bt-section">
            <h2 className="pe-heading">Past</h2>
            <Link className="wk-notebook" to={links.notebook}>Notebook ›</Link>
          </div>
          {data.past.map((i) => card(i, false))}
        </>
      )}
    </div>
  );

  let detail: ReactNode = null;
  if (open.kind === "new") {
    detail = <LandSessionEditor key={`new-${location.search}`} workoutId={null} clubId={clubId} client={client} />;
  } else if (open.kind === "edit") {
    detail = <LandSessionEditor key={open.id} workoutId={open.id} clubId={clubId} client={client} />;
  } else if (open.kind === "results") {
    detail = <ResultsPage key={open.id} workoutId={open.id} clubId={clubId} clubName={clubName} client={client} now={now} onChanged={onChanged} />;
  }

  return (
    <section className="coach-page wk-page">
      <div className="bt-head-row">
        <h1>Workouts</h1>
        {isNew && <Breadcrumb context={all.find((i) => i.workout.id === openId)?.workout.title} />}
        <Link className={isNew ? "cal-pill-button d-primary" : "cal-pill-button"} to={links.newWorkout(parseDay(todayText) ?? new Date())}>New land session</Link>
      </div>
      {asking && (
        <SeriesChoice title={`Delete ${asking.workout.title}?`} message="It disappears for everyone it was set for. Sessions already linked to it stay, unlinked."
          choices={[{ label: "Delete", destructive: true, onChoose: () => void remove(asking) }]}
          dismissLabel="Cancel" onDismiss={() => setAsking(null)} />
      )}
      <SplitView list={list} detail={detail} onBack={() => navigate(links.workouts)} />
    </section>
  );
}
