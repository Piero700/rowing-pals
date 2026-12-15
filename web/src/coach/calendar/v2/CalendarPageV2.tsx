import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { getSupabase } from "../../../lib/supabase";
import { addDays, dayText, monthTitle, parseDay, shortDay, time, weekStart } from "../../rules/calendarRules";
import type { ClubMember } from "../../rules/calendarTypes";
import { startOfDay } from "../../rules/dates";
import { CoachFilterBar, CoachFilterNotes } from "../../shared/CoachFilterBar";
import { filterPractices, resolveFilter, squadsInView, withFilterQuery } from "../../shared/coachFilter";
import { useCoachFilter } from "../../shared/useCoachFilter";
import { useCoachingTeam } from "../../shared/useCoachingTeam";
import { ListPanel } from "../../shell/ListPanel";
import { useWindowWidth } from "../../shell/useWindowWidth";
import { PANEL_OVERLAY_PX } from "../../tokens";
import { AddMenu } from "../AddMenu";
import { CalIcon } from "../CalIcons";
import { links } from "../calendarLinks";
import { BelowMonth } from "../BelowMonth";
import { loadMembers, loadMonth, loadNextWeek } from "../calendarService";
import type { MonthData, NextWeekData } from "../calendarTypes";
import { MonthCard } from "../MonthCard";
import { readCalendarView, storeCalendarView, type CalendarView } from "./calendarViewStore";
import { SessionPanel } from "./SessionPanel";
import { WeekAgenda } from "./WeekAgendaList";
import { nextSessionId, sessionsOnDay, weekAgenda } from "./weekAgenda";
import { Breadcrumb } from "../../shared/Breadcrumb";
import { LoadError } from "../../shared/LoadError";

/** The coach's Calendar in the new version (decision 125): the week as an agenda, or the month with its cells listing each
 * session. The chosen day is in the address (`/calendar/2026-12-04`) and the chosen session in `?session=`. `editor`
 * (an editor opened from the Calendar's address) takes the panel's place. */
export function CalendarPageV2({ clubId, client, now, editor }: { clubId: string; client?: SupabaseClient; now?: Date; editor?: ReactNode }) {
  const navigate = useNavigate();
  const params = useParams();
  const [query, setQuery] = useSearchParams();
  const today = useMemo(() => startOfDay(now ?? new Date()), [now]);
  const dayParam = params.day ?? (editor ? query.get("day") : null);
  const selected = useMemo(() => (dayParam ? parseDay(dayParam) : null) ?? today, [dayParam, today]);
  const month = new Date(selected.getFullYear(), selected.getMonth(), 1);
  const monthKey = dayText(month);

  const [view, setView] = useState<CalendarView>(readCalendarView);
  const chooseView = (v: CalendarView) => {
    storeCalendarView(v);
    setView(v);
  };

  const [data, setData] = useState<MonthData | null>(null);
  const [nextWeek, setNextWeek] = useState<NextWeekData | null>(null);
  const [members, setMembers] = useState<ClubMember[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);

  // Only the load for the month on show applies (as the old page does).
  useEffect(() => {
    let current = true;
    const first = parseDay(monthKey);
    if (!first) return;
    setData(null);
    setNextWeek(null);
    setError(null);
    (async () => {
      try {
        const supabase = client ?? getSupabase();
        const loaded = await loadMonth(supabase, clubId, first);
        const [upcoming, people] = await Promise.all([
          loadNextWeek(supabase, clubId, loaded.weekStartsOn, now ?? new Date()),
          // The groups are extra: without the members every answer counts as Not set.
          loadMembers(supabase, clubId).catch(() => [] as ClubMember[]),
        ]);
        if (!current) return;
        setData(loaded);
        setNextWeek(upcoming);
        setMembers(people);
      } catch (e) {
        if (current) setError(e instanceof Error ? e.message : "");
      }
    })();
    return () => {
      current = false;
    };
  }, [client, clubId, monthKey, now, tries]);

  // The Coach and Squad filter: practices for other squads drop out (whole-club ones stay), and so do the water sessions
  // that belonged to a practice that dropped out, which would otherwise stand alone.
  const team = useCoachingTeam(clubId, client);
  const [coachFilter, setCoachFilter] = useCoachFilter();
  const effective = useMemo(
    () => resolveFilter(coachFilter, team.coaches.map((c) => c.id), team.squads.map((x) => x.id), team.ready, team.myId),
    [coachFilter, team.coaches, team.squads, team.ready, team.myId],
  );
  const inView = useMemo(() => squadsInView(effective, team.squadCoaches, team.myId), [effective, team.squadCoaches, team.myId]);
  const shown = useMemo<MonthData | null>(() => {
    if (!data || inView === null) return data;
    const practices = filterPractices(data.practices, inView);
    const kept = new Set(practices.map((p) => p.id));
    const dropped = new Set(data.practices.filter((p) => !kept.has(p.id)).map((p) => p.id));
    return { ...data, practices, waterSessions: data.waterSessions.filter((w) => w.practiceId === null || !dropped.has(w.practiceId)) };
  }, [data, inView]);

  const goTo = (day: Date) => navigate(withFilterQuery(links.day(day), query.toString()));
  const startsOn = data?.weekStartsOn ?? "monday";
  const openWeek = weekStart(selected, startsOn);
  const openWeekTime = openWeek.getTime();
  const days = useMemo(() => (shown ? weekAgenda(new Date(openWeekTime), shown, today, members) : []), [shown, openWeekTime, today, members]);
  const next = useMemo(() => nextSessionId(days, now ?? new Date()), [days, now]);
  const pickedId = query.get("session") ?? next;

  const pick = (id: string) => {
    const q = new URLSearchParams(query);
    q.set("session", id);
    setQuery(q);
  };
  const closePanel = () => {
    const q = new URLSearchParams(query);
    q.delete("session");
    setQuery(q);
  };

  const showMonth = (by: number) => {
    const moved = new Date(month.getFullYear(), month.getMonth() + by, 1);
    const inMoved = today.getFullYear() === moved.getFullYear() && today.getMonth() === moved.getMonth();
    goTo(inMoved ? today : moved);
  };

  const linesOn = (day: Date): string[] =>
    shown ? sessionsOnDay(day, shown, members).filter((s) => !s.cancelled).map((s) =>
      [s.start ? time(s.start) : null, s.title, s.asksAvailability ? `✓${s.coming}` : null].filter(Boolean).join(" ")) : [];

  // The panel shows the session picked in the address; an editor opened from the Calendar's address takes its place.
  // With none picked the next session shows on a window wide enough for a panel beside the week; a narrow one would
  // cover the page with it, so there it is only highlighted. The default is never written into the address.
  const width = useWindowWidth();
  const openId = query.get("session") ?? (width >= PANEL_OVERLAY_PX && !editor ? next : null);
  const known = !!data && !!openId && [data.practices, data.events, data.workouts, data.waterSessions].some((list) => list.some((x) => x.id === openId));
  const sessionPanel = data && openId && known ? <SessionPanel id={openId} data={data} members={members} today={today} /> : null;

  const thisWeek = weekStart(today, startsOn).getTime() === openWeek.getTime();
  // One toolbar row (dense layout): the view tabs, the Coach and Squad chips, and the week's paging at the right end.
  const toolbar = (
    <div className="cal-view-bar cal-toolbar">
      <div className="cal-segment" role="group" aria-label="Calendar view">
        {(["week", "month"] as const).map((v) => (
          <button key={v} type="button" className="cal-segment-button" aria-pressed={view === v} onClick={() => chooseView(v)}>
            {v === "week" ? "Week" : "Month"}
          </button>
        ))}
      </div>
      <CoachFilterBar
        filter={coachFilter} onChange={setCoachFilter} coaches={team.coaches} squads={team.squads.map((x) => ({ id: x.id, name: x.name }))}
        squadCoaches={team.squadCoaches} myId={team.myId} loaded={team.ready}
        error={team.error} onRetry={team.reload} notes={false}
      />
      {view === "week" && (
        <div className="cal-week-nav">
          <button type="button" className="cal-text-button cal-page-arrow" aria-label="Previous week" title="Previous week" onClick={() => goTo(addDays(openWeek, -7))}>‹</button>
          <button type="button" className="cal-text-button" aria-current={thisWeek ? "true" : undefined} onClick={() => goTo(today)}>This week</button>
          <button type="button" className="cal-text-button cal-page-arrow" aria-label="Next week" title="Next week" onClick={() => goTo(addDays(openWeek, 7))}>›</button>
        </div>
      )}
    </div>
  );
  const list = (
    <>
      {error !== null && (
        <LoadError what="the calendar" detail={error} onRetry={() => setTries(tries + 1)} />
      )}
      {!data && error === null && <p className="cal-note" aria-busy="true">Loading…</p>}
      {data && view === "week" && <WeekAgenda days={days} selectedId={pickedId} onPick={pick} />}
      {data && view === "month" && (
        <MonthCard data={shown ?? data} month={month} selected={selected} today={today} onSelect={goTo} onMonth={showMonth} linesOn={linesOn} />
      )}
      <BelowMonth clubId={clubId} client={client} now={now} data={data} nextWeek={nextWeek} today={today} />
    </>
  );

  return (
    <section className="coach-page cal-page cal-page-v2">
      <div className="cal-head">
        <h1>Calendar</h1>
        <Breadcrumb context={view === "week" ? `Week of ${shortDay(openWeek)}` : monthTitle(month)} />
        <div className="cal-head-actions">
          <Link className="cal-head-button" to={links.shareWeek}>
            <CalIcon name="share" />
            Share week
          </Link>
          <Link className="cal-head-button" to={links.availability}>
            <CalIcon name="peopleCheck" />
            Who’s available
          </Link>
          <Link className="cal-head-button" to={links.attendance}>
            <CalIcon name="peopleCheck" />
            Attendance
          </Link>
          <AddMenu day={selected} primary />
        </div>
      </div>
      {toolbar}
      {/* The filter's load error and squads prompt sit on their own line under the toolbar, which stays one line. */}
      <CoachFilterNotes
        filter={coachFilter} coaches={team.coaches} squads={team.squads.map((x) => ({ id: x.id, name: x.name }))}
        squadCoaches={team.squadCoaches} myId={team.myId} loaded={team.ready} error={team.error} onRetry={team.reload}
      />
      <ListPanel list={list} panel={editor ?? sessionPanel} panelLabel="Session" onClose={closePanel} />
    </section>
  );
}
