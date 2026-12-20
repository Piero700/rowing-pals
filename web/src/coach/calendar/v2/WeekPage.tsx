import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { getSupabase } from "../../../lib/supabase";
import { NeedsDoingList } from "../../needs/NeedsDoingList";
import { useNeedsDoing, useNeedsYou } from "../../needs/NeedsYouContext";
import { weekName } from "../../needs/needsYouRules";
import { cardNotes } from "../../needs/clubNeeds";
import { isTicked } from "../../needs/needsDoing";
import { SetUpClubCard } from "../../needs/SetUpClubCard";
import { SquadTotalsCard } from "../../needs/SquadTotalsCard";
import { addDays, dayLabel, dayText, monthTitle, parseDay, weekStart } from "../../rules/calendarRules";
import type { ClubMember, CoachWorkout, WeekStart } from "../../rules/calendarTypes";
import { startOfDay } from "../../rules/dates";
import { announce } from "../../shared/announce";
import { Breadcrumb } from "../../shared/Breadcrumb";
import { CoachFilterBar, CoachFilterNotes } from "../../shared/CoachFilterBar";
import { filterPractices, withFilterQuery, withWeekQuery } from "../../shared/coachFilter";
import { countText, periodText } from "../../shared/display";
import { LoadError } from "../../shared/LoadError";
import { useCoachFilter } from "../../shared/useCoachFilter";
import { WaterFlagBadge } from "../../safety/WaterFlag";
import { ListPanel } from "../../shell/ListPanel";
import { useWindowWidth } from "../../shell/useWindowWidth";
import { PANEL_STACK_PX } from "../../tokens";
import { AddMenu } from "../AddMenu";
import { BelowMonth } from "../BelowMonth";
import { CalIcon } from "../CalIcons";
import { links } from "../calendarLinks";
import { loadMarksFor, loadMembers, loadMonth, loadNextWeek } from "../calendarService";
import type { MonthData, NextWeekData } from "../calendarTypes";
import { MonthCard } from "../MonthCard";
import { CopyWeekDialog } from "../plan/CopyWeekDialog";
import { MoveDialog } from "../plan/MoveDialog";
import { moveProblem, moveTarget, type MoveTarget } from "../plan/moveRules";
import { useDragToDay } from "../plan/useDragToDay";
import { usePlanning } from "../plan/usePlanning";
import type { WeekDrag } from "../plan/weekDrag";
import { FormDraftContext, type FormDraft } from "./FormPanel";
import { SessionPanel } from "./SessionPanel";
import { sessionsOnDay, weekAgenda, type AgendaContext } from "./weekAgenda";
import { WeekAgenda } from "./WeekAgendaList";
import { WeekBoard } from "./WeekBoard";

/** How far from today the week follows a form’s date. */
const DRAFT_YEARS = 2;

const message = (e: unknown) => (e instanceof Error ? e.message : "");

/** The month with only what is for the squads in view. What is for the whole club stays, an erg session for named rowers
 * stays when one of them is in view, and what belongs to a session that drops out goes with it, or it would stand alone. */
function inSquads(data: MonthData, view: Set<string> | null, squadsOf: (rowerId: string) => readonly string[]): MonthData {
  if (view === null) return data;
  const practices = filterPractices(data.practices, view);
  const kept = new Set(practices.map((p) => p.id));
  const dropped = new Set(data.practices.filter((p) => !kept.has(p.id)).map((p) => p.id));
  const stays = (x: { practiceId?: string | null }) => !x.practiceId || !dropped.has(x.practiceId);
  const forView = (w: CoachWorkout) => w.audience === "squads" ? (w.squadIds ?? []).some((id) => view.has(id))
    : w.audience === "rowers" ? (w.rowerIds ?? []).some((r) => squadsOf(r).some((id) => view.has(id))) : true;
  return {
    ...data, practices, events: filterPractices(data.events, view), waterSessions: data.waterSessions.filter(stays),
    workouts: data.workouts.filter((w) => stays(w) && forView(w)),
  };
}

/** The home (decision 130): the week as seven day columns with Needs doing and the squad's last four weeks under it, or the
 * month. The chosen day is in the address (`/calendar/2026-12-04`), as are `?view=month` and the session open
 * (`?session=`). An open session, or an `editor` opened from a Calendar address, sits beside the week or month at 1200 px
 * and wider, which stays as it is (decision 136); below that it is the page. While a form is open the week follows the day in
 * it, and looking at another week (`?week=`) leaves the form alone. */
export function WeekPage({ clubId, client, now, editor }: { clubId: string; client?: SupabaseClient; now?: Date; editor?: ReactNode }) {
  const navigate = useNavigate();
  const params = useParams();
  const [query, setQuery] = useSearchParams();
  const wide = useWindowWidth() >= PANEL_STACK_PX;
  const { data: needsData, team, today: needsToday, error: needsError, refresh, showWeek, lines: needLines, done: needsDone } = useNeedsYou();
  const { view: inView, doing } = useNeedsDoing();
  const [coachFilter, setCoachFilter] = useCoachFilter();
  const today = useMemo(() => startOfDay(now ?? needsToday), [now, needsToday]);
  const editing = editor !== undefined && editor !== null;
  const [draft, setDraft] = useState<FormDraft | null>(null);
  // A year half typed in the form's date isn't somewhere to go.
  const draftDay = editing && draft && Math.abs(draft.day.getFullYear() - today.getFullYear()) <= DRAFT_YEARS ? dayText(draft.day) : null;
  const dayParam = editing ? query.get("week") ?? draftDay ?? query.get("day") : params.day ?? null;
  const selected = useMemo(() => (dayParam ? parseDay(dayParam) : null) ?? today, [dayParam, today]);
  const month = new Date(selected.getFullYear(), selected.getMonth(), 1);
  const monthKey = dayText(month);
  const view = query.get("view") === "month" ? "month" : "week";

  const [data, setData] = useState<MonthData | null>(null);
  const [nextWeek, setNextWeek] = useState<NextWeekData | null>(null);
  const [members, setMembers] = useState<ClubMember[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  // Copying or moving reads the month again behind the one on show.
  const loadedMonth = useRef<string | null>(null);

  // Only the load for the month on show applies. A week is always inside the month of any of its days: the month is read
  // in whole weeks.
  useEffect(() => {
    let current = true;
    const first = parseDay(monthKey);
    if (!first) return;
    if (loadedMonth.current !== monthKey) setData(null);
    setError(null);
    (async () => {
      try {
        const supabase = client ?? getSupabase();
        const [loaded, people] = await Promise.all([
          loadMonth(supabase, clubId, first),
          // The groups are extra: without the members every answer counts as Not set.
          loadMembers(supabase, clubId).catch(() => [] as ClubMember[]),
        ]);
        if (!current) return;
        loadedMonth.current = monthKey;
        setData(loaded);
        setMembers(people);
      } catch (e) {
        if (current) setError(message(e));
      }
    })();
    return () => {
      current = false;
    };
  }, [client, clubId, monthKey, tries]);

  // The club's first day of the week, kept while another month loads or fails: the arrows and the lines go by it.
  const readStart = data?.weekStartsOn ?? needsData?.weekStartsOn ?? null;
  const [keptStart, setKeptStart] = useState<WeekStart | null>(null);
  useEffect(() => {
    if (readStart !== null) setKeptStart(readStart);
  }, [readStart]);
  const knownStart = readStart ?? keptStart;
  const startsOn = knownStart ?? "monday";
  const openWeek = weekStart(selected, startsOn);
  const openWeekTime = openWeek.getTime();
  const isThisWeek = weekStart(today, startsOn).getTime() === openWeekTime;

  // The month's "next week" card, only where it shows.
  const needsNext = view === "month" && data !== null;
  useEffect(() => {
    if (!needsNext) return;
    let current = true;
    (async () => {
      try {
        const found = await loadNextWeek(client ?? getSupabase(), clubId, startsOn, now ?? new Date());
        if (current) setNextWeek(found);
      } catch (e) {
        console.warn("Next week’s answers couldn’t be read:", message(e));
      }
    })();
    return () => {
      current = false;
    };
  }, [needsNext, client, clubId, startsOn, now]);

  // Which of the week's sessions have a register. Until that is known (or if it can't be read) a card says nothing of it.
  const [marked, setMarked] = useState<ReadonlySet<string> | null>(null);
  useEffect(() => {
    setMarked(null);
    if (!data) return;
    let current = true;
    const [from, to, moment] = [new Date(openWeekTime), addDays(new Date(openWeekTime), 7), now ?? new Date()];
    const started = data.practices.filter((p) => !p.cancelled && p.startsAt >= from && p.startsAt < to && p.startsAt <= moment).map((p) => p.id);
    (async () => {
      try {
        const marks = await loadMarksFor(client ?? getSupabase(), started);
        if (current) setMarked(new Set(marks.map((m) => m.practiceId)));
      } catch (e) {
        console.warn("The week’s registers couldn’t be read:", message(e));
      }
    })();
    return () => {
      current = false;
    };
  }, [client, data, openWeekTime, now]);

  // The lines follow the week on show, and go back to this week when the page is left.
  useEffect(() => {
    if (knownStart !== null) showWeek(isThisWeek || view === "month" ? null : new Date(openWeekTime));
  }, [knownStart, isThisWeek, view, openWeekTime, showWeek]);
  useEffect(() => () => showWeek(null), [showWeek]);
  // Coming back to the page asks for what has changed since; the first visit is already loading.
  const onOpen = useRef({ again: needsData !== null, refresh, reload: team.reload });
  useEffect(() => {
    if (!onOpen.current.again) return;
    onOpen.current.refresh();
    onOpen.current.reload();
  }, []);

  const shown = useMemo(() => data && inSquads(data, inView, team.squadsOf), [data, inView, team.squadsOf]);
  const context = useMemo<AgendaContext>(() => ({ now: now ?? new Date(), marked }), [now, marked]);
  // Safety jobs still open on an outing show on its card too (decision 137, draft A).
  const notes = useMemo(() => cardNotes(needLines ?? [], (l) => isTicked(l, needsDone)), [needLines, needsDone]);
  const days = useMemo(() => {
    const week = shown ? weekAgenda(new Date(openWeekTime), shown, today, members, context) : [];
    if (notes.size === 0) return week;
    return week.map((d) => ({ ...d, sessions: d.sessions.map((s) => (s.kind === "practice" && notes.has(s.id) ? { ...s, warning: notes.get(s.id) } : s)) }));
  }, [shown, openWeekTime, today, members, context, notes]);

  /** To a day's week, in the view that is open: only Week and Month change the view (decision 136). */
  const goTo = (day: Date) => {
    if (editing) change("week", dayText(day));
    else navigate(withWeekQuery(links.day(day), query.toString()));
  };
  const change = (name: string, value: string | null) => {
    const q = new URLSearchParams(query);
    if (value === null) q.delete(name);
    else q.set(name, value);
    setQuery(q);
  };
  const showMonth = (by: number) => {
    const moved = new Date(month.getFullYear(), month.getMonth() + by, 1);
    const inMoved = today.getFullYear() === moved.getFullYear() && today.getMonth() === moved.getMonth();
    goTo(inMoved ? today : moved);
  };

  // Copy last week and moving (decision 133), once the database has them.
  const planning = usePlanning(client);
  const [copying, setCopying] = useState(false);
  const [moving, setMoving] = useState<{ target: MoveTarget; to?: Date } | null>(null);
  const [body, setBody] = useState<HTMLDivElement | null>(null);
  const moment = () => now ?? new Date();
  const canMove = (id: string) => planning && !!data && moveTarget(id, data, moment(), marked) !== null;
  const dragging = useDragToDay(body, {
    enabled: planning && view === "week" && !editing && data !== null && moving === null && !copying,
    canMove,
    canDrop: (id, day) => {
      const target = data && moveTarget(id, data, moment(), marked);
      return !!target && moveProblem(target, day, moment()) === null;
    },
    onDrop: (id, day) => {
      const target = data && moveTarget(id, data, moment(), marked);
      if (target) setMoving({ target, to: day });
    },
  });
  const drag: WeekDrag = { id: dragging?.id ?? null, over: dragging?.over ?? null, canMove };
  const reload = useCallback(() => {
    setTries((n) => n + 1);
    refresh();
  }, [refresh]);
  // What the form saved, cancelled or deleted is read once it has gone.
  const wasEditing = useRef(editing);
  useEffect(() => {
    if (wasEditing.current && !editing) reload();
    wasEditing.current = editing;
  }, [editing, reload]);
  // A new date in the form brings its week back into view.
  const followed = useRef<string | null>(null);
  useEffect(() => {
    const before = followed.current;
    followed.current = draftDay;
    if (before !== null && draftDay !== null && before !== draftDay && query.has("week")) {
      setQuery((q) => {
        q.delete("week");
        return q;
      }, { replace: true });
    }
  }, [draftDay, query, setQuery]);
  const copied = (count: number) => {
    setCopying(false);
    announce(`${countText(count, "session")} copied.`);
    reload();
  };
  const moved = (day: Date) => {
    const was = moving;
    setMoving(null);
    if (!was) return;
    announce(`${was.target.title} moved to ${dayLabel(day)}.`);
    reload();
    // From the session itself, go with it: the new day can be in another week.
    if (!was.to) navigate(withWeekQuery(links.dayWith(day, was.target.id), query.toString()));
  };
  // A week that is over has nowhere to copy to.
  const canCopy = planning && view === "week" && knownStart !== null && addDays(openWeek, 7) > moment();
  const before = addDays(openWeek, -7);

  const openId = query.get("session");
  const known = !!data && !!openId && [data.practices, data.events, data.workouts, data.waterSessions].some((list) => list.some((x) => x.id === openId));
  const session = data && openId && known && !editor ? <SessionPanel id={openId} data={data} members={members} today={today} client={client}
      onGone={() => {
        closeSession();
        reload();
      }}
      onMove={canMove(openId) ? () => setMoving({ target: moveTarget(openId, data, moment(), marked)! }) : undefined} /> : null;
  const top = useRef<HTMLElement>(null);
  // The keyboard goes on from the session's name, and back on its card after Close.
  const focusNext = useRef<{ on: "name" } | { on: "card"; id: string } | null>(null);
  const pick = (id: string) => {
    // Beside an editor the session takes its place (an editor with changes asks first).
    if (editor) {
      navigate(withWeekQuery(`${links.day(selected)}?session=${encodeURIComponent(id)}`, query.toString()));
      return;
    }
    // With no room for the panel beside the week, a session opens on its own page (decision 130).
    if (!wide && data?.practices.some((p) => p.id === id)) {
      navigate(links.session(id));
      return;
    }
    if (!wide && data?.workouts.some((w) => w.id === id)) {
      navigate(links.ergSession(id));
      return;
    }
    focusNext.current = { on: "name" };
    change("session", id);
  };
  const closeSession = () => {
    if (openId) focusNext.current = { on: "card", id: openId };
    change("session", null);
  };
  useEffect(() => {
    const next = focusNext.current;
    if (!next || !top.current) return;
    const found = next.on === "name" ? top.current.querySelector<HTMLElement>(".sp-title")
      : [...top.current.querySelectorAll<HTMLElement>("[data-session]")].find((x) => x.dataset.session === next.id);
    if (!found || (next.on === "card") === (session !== null)) return;
    focusNext.current = null;
    found.focus({ preventScroll: next.on === "name" });
  });

  const dialogs = (
    <>
      {copying && (
        <CopyWeekDialog clubId={clubId} week={openWeek} now={now} inView={(m) => inSquads(m, inView, team.squadsOf)} filtered={inView !== null} client={client}
          onCopied={copied} onClose={() => setCopying(false)} />
      )}
      {moving && <MoveDialog target={moving.target} to={moving.to} now={now} client={client} onMoved={moved} onClose={() => setMoving(null)} />}
    </>
  );

  const asPage = session !== null && !wide;
  const pageOnly = asPage || (editing && !wide);
  useEffect(() => {
    if (pageOnly) top.current?.scrollIntoView?.({ block: "start" });
  }, [pageOnly]);
  if (asPage) {
    return (
      <section ref={top} className="coach-page cal-page cal-page-v2">
        <div className="cal-head">
          <button type="button" className="cal-text-button" onClick={closeSession}>‹ {view === "month" ? "Month" : "Week"}</button>
        </div>
        {session}
        {dialogs}
      </section>
    );
  }

  const name = weekName(openWeek, today, startsOn);
  const title = view === "month" ? monthTitle(month) : `${name.charAt(0).toUpperCase()}${name.slice(1)}`.replace(/^The week/, "Week");
  const squads = team.squads.map((x) => ({ id: x.id, name: x.name }));
  const filterProps = {
    filter: coachFilter, coaches: team.coaches, squads, squadCoaches: team.squadCoaches, myId: team.myId, loaded: team.ready, error: team.error, onRetry: team.reload,
  };
  const panel = editing ? <FormDraftContext.Provider value={setDraft}>{editor}</FormDraftContext.Provider> : (session && (
    <>
      <button type="button" className="cal-text-button sp-close" onClick={closeSession}>Close</button>
      {session}
    </>
  ));

  const list = (
    <>
      {error !== null && <LoadError what="the week" detail={error} onRetry={() => setTries(tries + 1)} />}
      {!data && error === null && <p className="cal-note" aria-busy="true">Loading…</p>}
      {data && canCopy && !editing && days.every((d) => d.sessions.length === 0) && (
        <div className="wk-empty">
          <p>Nothing on this week yet.</p>
          <button type="button" className="cal-head-button" onClick={() => setCopying(true)}>Copy last week</button>
        </div>
      )}
      {data && view === "week" && (wide
        ? <WeekBoard days={days} selectedId={openId} draft={editing ? draft : null} beside={!!panel} drag={drag} onPick={pick} />
        : <WeekAgenda days={days} selectedId={openId} drag={drag} onPick={pick} />)}
      {data && view === "month" && (
        <MonthCard data={shown ?? data} month={month} selected={selected} today={today} onSelect={goTo} onMonth={showMonth} onPick={pick}
          selectedId={openId} draft={editing ? draft : null} beside={!!panel} sessionsOn={(day) => (shown ? sessionsOnDay(day, shown, members, context) : [])} />
      )}
      {view === "month" && <BelowMonth clubId={clubId} client={client} now={now} data={data} nextWeek={nextWeek} today={today} />}
    </>
  );
  // Lines for another week are never shown under this one while the new ones load.
  const doingThisWeek = needsData && dayText(needsData.from) === dayText(openWeek) ? doing : null;

  // Under the week, in its own column: a long form beside it doesn't push this down.
  const under = view === "week" && (
    <div className="nd-row">
      {needsError !== null
          ? <LoadError what="what needs doing" detail={needsError} onRetry={() => refresh(true)} />
          : (
            <>
              <NeedsDoingList clubId={clubId} doing={doingThisWeek} client={client} />
              <SquadTotalsCard view={inView} />
            </>
          )}
    </div>
  );

  return (
    <section ref={top} className="coach-page cal-page cal-page-v2">
      <div className="cal-head">
        <h1>{title}</h1>
        <Breadcrumb context={view === "week" ? periodText(openWeek, addDays(openWeek, 6)) : null} />
        <div className="cal-head-actions">
          {/* The water flag the safety officer set (decision 137); nothing when none is up. */}
          <WaterFlagBadge clubId={clubId} client={client} />
          <Link className="cal-head-button" to={withFilterQuery(links.availableWeek(openWeek), query.toString())}>
            <CalIcon name="peopleCheck" />
            Who’s available
          </Link>
          <Link className="cal-head-button" to={links.shareWeek}>
            <CalIcon name="share" />
            Share week
          </Link>
          {/* With a form open the blue button is the form's own. */}
          {!editing && <AddMenu day={selected} primary copy={canCopy ? { detail: `The sessions of ${periodText(before, addDays(before, 6))}, into this week.`, onChoose: () => setCopying(true) } : undefined} />}
        </div>
      </div>
      <div className="cal-view-bar cal-toolbar">
        <div className="cal-segment" role="group" aria-label="View">
          {(["week", "month"] as const).map((v) => (
            <button key={v} type="button" className="cal-segment-button" aria-pressed={view === v} onClick={() => change("view", v === "month" ? v : null)}>
              {v === "week" ? "Week" : "Month"}
            </button>
          ))}
        </div>
        <CoachFilterBar {...filterProps} onChange={setCoachFilter} notes={false} />
        {view === "week" && (
          <div className="cal-week-nav">
            <button type="button" className="cal-text-button cal-page-arrow" aria-label="Previous week" title="Previous week" onClick={() => goTo(addDays(knownStart === null ? selected : openWeek, -7))}>‹</button>
            <button type="button" className="cal-text-button" aria-current={isThisWeek ? "true" : undefined} onClick={() => goTo(today)}>Today</button>
            <button type="button" className="cal-text-button cal-page-arrow" aria-label="Next week" title="Next week" onClick={() => goTo(addDays(knownStart === null ? selected : openWeek, 7))}>›</button>
          </div>
        )}
      </div>
      <CoachFilterNotes {...filterProps} />
      {view === "week" && !panel && team.ready && team.error === null && team.canManage && (
        <SetUpClubCard clubId={clubId} hasSquads={team.squads.length > 0} client={client} />
      )}
      <ListPanel list={<><div ref={setBody} className="wk-body">{list}</div>{under}</>} panel={panel} panelLabel="Session" onClose={editing ? () => navigate(withWeekQuery(links.day(selected), query.toString())) : closeSession} />
      {dragging && (
        <div className="wk-ghost" aria-hidden="true" style={{ left: dragging.x, top: dragging.y }}>
          <strong>{data && moveTarget(dragging.id, data, moment(), marked)?.title}</strong>
          <span className="num">{dragging.over ? dayLabel(parseDay(dragging.over)!) : "Drop it on another day"}</span>
        </div>
      )}
      {dialogs}
    </section>
  );
}
