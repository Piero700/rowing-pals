import { Link } from "react-router-dom";
import { CalIcon } from "./CalIcons";
import { links } from "./calendarLinks";
import { nextWeekSummary, upcomingEvents } from "./calendarModel";
import type { MonthData, NextWeekData } from "./calendarTypes";
import { EventCard } from "./DaySections";

/** Under the month: Announcements and Challenges (built in Tasks 5.1 and 5.3, so for now a heading with a line), next
 * week's availability as one card that opens Who's available, and the races and events coming up. */
export function BelowMonth({ data, nextWeek, today }: { data: MonthData | null; nextWeek: NextWeekData | null; today: Date }) {
  const summary = nextWeek ? nextWeekSummary(nextWeek) : null;
  const upcoming = data ? upcomingEvents(data, today) : [];
  return (
    <div className="cal-below">
      <section>
        <h2 className="cal-section-title">Announcements</h2>
        <p className="cal-note">Announcements will show here.</p>
      </section>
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
