import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getSupabase } from "../../lib/supabase";
import { loadAnnouncements, loadAuthorNames } from "../announcements/announcementService";
import { useNow } from "../announcements/useNow";
import { isLive, listLine, type Announcement } from "../rules/announcementRules";
import { CalIcon } from "./CalIcons";
import { links } from "./calendarLinks";
import { nextWeekSummary, upcomingEvents } from "./calendarModel";
import type { MonthData, NextWeekData } from "./calendarTypes";
import { EventCard } from "./DaySections";

const FORTNIGHT_MS = 14 * 24 * 60 * 60 * 1000;

/** The announcements on rowers' Feeds, and those that came off in the last two weeks (CalendarAnnouncementsSection;
 * decision 75). Extra on the Calendar: if they can't be read, or there are none, the section is left out. */
function AnnouncementsSection({ clubId, client, now: fixed }: { clubId: string; client?: SupabaseClient; now?: Date }) {
  const now = useNow(fixed);
  const [rows, setRows] = useState<Announcement[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  useEffect(() => {
    let current = true;
    (async () => {
      try {
        const db = client ?? getSupabase();
        const found = await loadAnnouncements(db, clubId, new Date(Date.now() - FORTNIGHT_MS));
        const authors = await loadAuthorNames(db, found.flatMap((a) => (a.createdBy ? [a.createdBy] : []))).catch(() => ({} as Record<string, string>));
        if (!current) return;
        setRows(found);
        setNames(authors);
      } catch {
        if (current) setRows([]);
      }
    })();
    return () => {
      current = false;
    };
  }, [client, clubId]);
  if (rows.length === 0) return null;
  const liveCount = rows.filter((a) => isLive(a, now)).length;
  return (
    <section>
      <h2 className="cal-section-title">Announcements</h2>
      <p className="cal-note num">{liveCount} on rowers’ Feeds</p>
      <div className="cal-cards">
        {rows.map((a) => (
          <Link key={a.id} to={`/announcements/${a.id}`} className={`cal-card cal-card-link${isLive(a, now) ? "" : " an-ended"}`}>
            <span className="cal-tile cal-tile-brand"><CalIcon name="megaphone" className="cal-icon" /></span>
            <span className="cal-card-text">
              <span className="cal-card-title">{a.heading}</span>
              <span className="cal-card-sub num">{listLine(a, a.createdBy ? names[a.createdBy] ?? null : null, now)}</span>
            </span>
            <CalIcon name="chevronRight" className="cal-icon cal-icon-faint" />
          </Link>
        ))}
      </div>
      <p className="cal-note">Tap one to change it or take it down. New ones come from Add.</p>
    </section>
  );
}

/** Under the month: Announcements, Challenges (built in Task 5.3, so for now a heading with a line), next week's
 * availability as one card that opens Who's available, and the races and events coming up. */
export function BelowMonth(
  { clubId, data, nextWeek, today, client, now }: { clubId: string; data: MonthData | null; nextWeek: NextWeekData | null; today: Date; client?: SupabaseClient; now?: Date },
) {
  const summary = nextWeek ? nextWeekSummary(nextWeek) : null;
  const upcoming = data ? upcomingEvents(data, today) : [];
  return (
    <div className="cal-below">
      <AnnouncementsSection clubId={clubId} client={client} now={now} />
      <section>
        <h2 className="cal-section-title">Challenges</h2>
        <p className="cal-note">Challenges will show here.</p>
      </section>
      {summary && (
        <Link className="cal-card cal-card-link cal-card-tint" to={links.availability}>
          <span className="cal-tile cal-tile-brand"><CalIcon name="peopleCheck" className="cal-icon" /></span>
          <span className="cal-card-text">
            <span className="cal-card-title">Next week’s availability</span>
            <span className="cal-card-sub num">{summary}</span>
          </span>
          <CalIcon name="chevronRight" className="cal-icon cal-icon-faint" />
        </Link>
      )}
      {data && upcoming.length > 0 && (
        <section>
          <h2 className="cal-section-title">Races and events coming up</h2>
          <div className="cal-cards">
            {upcoming.map((e) => <EventCard key={e.id} data={data} event={e} />)}
          </div>
        </section>
      )}
      <p className="cal-note">Weekly practices fill in by themselves until their end date.</p>
    </div>
  );
}
