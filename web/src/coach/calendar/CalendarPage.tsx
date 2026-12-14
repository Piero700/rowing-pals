import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { getSupabase } from "../../lib/supabase";
import { dayText, parseDay } from "../rules/calendarRules";
import { useWide } from "../shell/useWide";
import { BelowMonth } from "./BelowMonth";
import { CalIcon } from "./CalIcons";
import { loadMonth, loadNextWeek } from "./calendarService";
import { links } from "./calendarLinks";
import { shownDays } from "./calendarModel";
import type { MonthData, NextWeekData } from "./calendarTypes";
import { DaySections } from "./DaySections";
import { MonthCard } from "./MonthCard";

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** The coach's Calendar (CoachCalendarView; decisions 122, 123): the month with the chosen week opened into chips, and
 * the chosen day's sections beside it (today and tomorrow when today is chosen). The day is in the address,
 * `/calendar/2026-12-04`, so a link or a reload comes back to it. `editor` takes the day sections' place: an editor
 * (practice, event) opens in the right column beside the month. */
export function CalendarPage({ clubId, client, now, editor }: { clubId: string; client?: SupabaseClient; now?: Date; editor?: ReactNode }) {
  const wide = useWide();
  const navigate = useNavigate();
  const params = useParams();
  const [query] = useSearchParams();
  const today = useMemo(() => startOfDay(now ?? new Date()), [now]);
  // An editor in the right column (`editor`) has no day in the address; a `?day=` it was opened for picks the month.
  const dayText_ = params.day ?? (editor ? query.get("day") : null);
  const selected = useMemo(() => (dayText_ ? parseDay(dayText_) : null) ?? today, [dayText_, today]);
  const month = new Date(selected.getFullYear(), selected.getMonth(), 1);

  const [data, setData] = useState<MonthData | null>(null);
  const [nextWeek, setNextWeek] = useState<NextWeekData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const monthKey = dayText(month);

  const [tries, setTries] = useState(0);

  // Only the load for the month on show applies: a slower answer for an earlier month is dropped, and the old month's
  // rows never sit under the new month's grid.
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
        const next = await loadNextWeek(supabase, clubId, loaded.weekStartsOn, now ?? new Date());
        if (!current) return;
        setData(loaded);
        setNextWeek(next);
      } catch (e) {
        if (current) setError(`Couldn’t load the calendar. ${e instanceof Error ? e.message : ""}`.trim());
      }
    })();
    return () => {
      current = false;
    };
  }, [client, clubId, monthKey, now, tries]);

  const select = (day: Date) => navigate(links.day(day));
  const showMonth = (by: number) => {
    const moved = new Date(month.getFullYear(), month.getMonth() + by, 1);
    const inMoved = today.getFullYear() === moved.getFullYear() && today.getMonth() === moved.getMonth();
    select(inMoved ? today : moved);
  };
  const days = shownDays(selected, today);

  const monthCard = data && (
    <MonthCard data={data} month={month} selected={selected} today={today} onSelect={select} onMonth={showMonth} />
  );
  const daySections = editor ?? (error ? null : <DaySections data={data} days={days} today={today} />);
  const below = <BelowMonth clubId={clubId} client={client} now={now} data={data} nextWeek={nextWeek} today={today} />;

  return (
    <section className="coach-page cal-page">
      <div className="cal-head">
        <h1>Calendar</h1>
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
        </div>
      </div>
      {error && (
        <div className="cal-error-row">
          <p className="cal-error" role="alert">{error}</p>
          <button type="button" className="cal-text-button" onClick={() => setTries(tries + 1)}>Try again</button>
        </div>
      )}
      <div className={wide ? "cal-layout cal-wide" : "cal-layout"}>
        <div className="cal-main">
          {monthCard ?? (error ? null : <p className="cal-note" aria-busy="true">Loading…</p>)}
          {wide && below}
        </div>
        <div className="cal-days">{daySections}</div>
        {!wide && <div className="cal-main">{below}</div>}
      </div>
    </section>
  );
}
