import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getSupabase } from "../../lib/supabase";
import { loadAnnouncements, loadAuthorNames } from "../announcements/announcementService";
import { useNow } from "../announcements/useNow";
import { isLive, listLine, type Announcement } from "../rules/announcementRules";
import { day, eventStatus, kindLabel, pieceLabel, status, type Challenge, type ErgEvent } from "../rules/challengeRules";
import { days as challengeDays, eventWhen, when as challengeWhen } from "../rules/challengeText";
import { loadChallenges } from "../club/challengeService";
import { loadErgEvents } from "../club/ergEventService";
import { clickOrTap } from "../shared/display";
import { useVersion } from "../version/VersionContext";
import { CalIcon } from "./CalIcons";
import { links } from "./calendarLinks";
import { nextWeekSummary, upcomingEvents } from "./calendarModel";
import type { MonthData, NextWeekData } from "./calendarTypes";
import { EventCard } from "./DaySections";

const FORTNIGHT_MS = 14 * 24 * 60 * 60 * 1000;

/** The announcements on rowers' Feeds, and those that came off in the last two weeks (CalendarAnnouncementsSection;
 * decision 75). Extra on the Calendar: with none, the section is left out; if they can't be read it says so, with Try again. */
function AnnouncementsSection({ clubId, client, now: fixed }: { clubId: string; client?: SupabaseClient; now?: Date }) {
  const isNew = useVersion().version === "new";
  const now = useNow(fixed);
  const [rows, setRows] = useState<Announcement[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [failed, setFailed] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let current = true;
    setFailed(null);
    (async () => {
      try {
        const db = client ?? getSupabase();
        const found = await loadAnnouncements(db, clubId, new Date(Date.now() - FORTNIGHT_MS));
        const authors = await loadAuthorNames(db, found.flatMap((a) => (a.createdBy ? [a.createdBy] : []))).catch(() => ({} as Record<string, string>));
        if (!current) return;
        setRows(found);
        setNames(authors);
      } catch (e) {
        if (current) {
          setRows([]);
          setFailed(e instanceof Error && e.message ? e.message : "");
        }
      }
    })();
    return () => {
      current = false;
    };
  }, [client, clubId, tries]);
  if (failed !== null) {
    return (
      <section>
        <h2 className="cal-section-title">Announcements</h2>
        <div className="cal-error-row">
          <p className="cal-error" role="alert">{`Couldn’t load the announcements. ${failed}`.trim()}</p>
          <button type="button" className="cal-text-button" onClick={() => setTries(tries + 1)}>Try again</button>
        </div>
      </section>
    );
  }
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
      <p className="cal-note">{clickOrTap(isNew, "Click", "Tap")} one to change it or take it down. New ones come from Add.</p>
    </section>
  );
}

/** Challenges and erg events on now and coming up (CalendarChallengesSection, CoachChallengesModel; decision 91), so a coach can
 * follow and change them: erg events first, soonest first, then challenges, soonest first. Extra on the Calendar: if they
 * can't be read, or there are none, the section is left out. */
function ChallengesSection({ clubId, client, now: fixed }: { clubId: string; client?: SupabaseClient; now?: Date }) {
  const isNew = useVersion().version === "new";
  const now = useNow(fixed);
  const [rows, setRows] = useState<Challenge[]>([]);
  const [events, setEvents] = useState<ErgEvent[]>([]);
  useEffect(() => {
    let current = true;
    (async () => {
      try {
        const db = client ?? getSupabase();
        // The iPhone reads each on its own: one that can't be read leaves just that kind out.
        const [foundChallenges, foundEvents] = await Promise.all([loadChallenges(db, clubId).catch((): Challenge[] => []), loadErgEvents(db, clubId).catch((): ErgEvent[] => [])]);
        if (!current) return;
        setRows(foundChallenges);
        setEvents(foundEvents);
      } catch {
        if (current) {
          setRows([]);
          setEvents([]);
        }
      }
    })();
    return () => {
      current = false;
    };
  }, [client, clubId]);
  const today = day(now);
  const liveEvents = events.filter((e) => eventStatus(e, now) !== "finished").sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  const live = rows.filter((c) => status(c, today) !== "finished").sort((a, b) => a.startsOn.localeCompare(b.startsOn));
  if (live.length === 0 && liveEvents.length === 0) return null;
  return (
    <section>
      <h2 className="cal-section-title">Challenges and erg events</h2>
      <div className="cal-cards">
        {liveEvents.map((e) => (
          <Link key={e.id} to={`/challenges/event/${e.id}`} className="cal-card cal-card-link">
            <span className="cal-tile cal-tile-brand"><CalIcon name="flag" className="cal-icon" /></span>
            <span className="cal-card-text">
              <span className="cal-card-title">{e.title}</span>
              <span className="cal-card-sub num">{`Erg event · ${pieceLabel(e)} · ${eventWhen(e, now)}`}</span>
            </span>
            <CalIcon name="chevronRight" className="cal-icon cal-icon-faint" />
          </Link>
        ))}
        {live.map((c) => (
          <Link key={c.id} to={`/challenges/${c.id}`} className="cal-card cal-card-link">
            <span className="cal-tile cal-tile-brand"><CalIcon name="rankings" className="cal-icon" /></span>
            <span className="cal-card-text">
              <span className="cal-card-title">{c.title}</span>
              <span className="cal-card-sub num">{`${kindLabel(c.kind)} · ${challengeDays(c)} · ${challengeWhen(c, now)}`}</span>
            </span>
            <CalIcon name="chevronRight" className="cal-icon cal-icon-faint" />
          </Link>
        ))}
      </div>
      <p className="cal-note">{clickOrTap(isNew, "Click", "Tap")} one to see how it’s going, change it or delete it. New ones come from Add.</p>
    </section>
  );
}

/** Under the month: Announcements, Challenges and erg events, next week's availability as one card that opens Who's available,
 * and the races and events coming up. */
export function BelowMonth(
  { clubId, data, nextWeek, today, client, now }: { clubId: string; data: MonthData | null; nextWeek: NextWeekData | null; today: Date; client?: SupabaseClient; now?: Date },
) {
  const summary = nextWeek ? nextWeekSummary(nextWeek) : null;
  const upcoming = data ? upcomingEvents(data, today) : [];
  return (
    <div className="cal-below">
      <AnnouncementsSection clubId={clubId} client={client} now={now} />
      <ChallengesSection clubId={clubId} client={client} now={now} />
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
