import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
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
 * `/calendar/2026-12-04`, so a link or a reload comes back to it. */
export function CalendarPage({ clubId, client, now }: { clubId: string; client?: SupabaseClient; now?: Date }) {
  const wide = useWide();
  const navigate = useNavigate();
  const params = useParams();
  const today = useMemo(() => startOfDay(now ?? new Date()), [now]);
  const selected = useMemo(() => (params.day ? parseDay(params.day) : null) ?? today, [params.day, today]);
  const month = new Date(selected.getFullYear(), selected.getMonth(), 1);

  const [data, setData] = useState<MonthData | null>(null);
  const [nextWeek, setNextWeek] = useState<NextWeekData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const monthKey = dayText(month);

  const load = useCallback(async () => {
    const supabase = client ?? getSupabase();
    const first = parseDay(monthKey);
    if (!first) return;
    try {
      const loaded = await loadMonth(supabase, clubId, first);
      setData(loaded);
      setError(null);
      // Next week is an extra: without it the month still shows.
      try {
        setNextWeek(await loadNextWeek(supabase, clubId, loaded.weekStartsOn, now ?? new Date()));
      } catch (e) {
        console.warn("Next week couldn't be read:", e instanceof Error ? e.message : e);
        setNextWeek(null);
      }
    } catch (e) {
      setError(`Couldn’t load the calendar. ${e instanceof Error ? e.message : ""}`.trim());
    }
  }, [client, clubId, monthKey, now]);

  useEffect(() => {
    void load();
  }, [load]);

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
  const daySections = (
    <DaySections data={data} days={days} today={today} />
  );
  const below = <BelowMonth data={data} nextWeek={nextWeek} today={today} />;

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
        </div>
      </div>
      {error && <p className="cal-error" role="alert">{error}</p>}
      <div className={wide ? "cal-layout cal-wide" : "cal-layout"}>
        <div className="cal-main">
          {monthCard ?? <p className="cal-note" aria-busy="true">Loading…</p>}
          {wide && below}
        </div>
        <div className="cal-days">{daySections}</div>
        {!wide && <div className="cal-main">{below}</div>}
      </div>
    </section>
  );
}
