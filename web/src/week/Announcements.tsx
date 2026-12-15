import { useState } from "react";
import { GroupedCard } from "../components/GroupedCard";
import { postedText } from "../coach/rules/announcementRules";
import type { WeekAnnouncement } from "./liveAnnouncements";

function Notice({ notice, now }: { notice: WeekAnnouncement; now: Date }) {
  const [open, setOpen] = useState(false);
  const posted = <span className="week-sub num">{`Posted ${postedText(notice.postedAt, now)}`}</span>;
  if (!notice.message) {
    return <div className="week-row week-notice"><span className="week-title">{notice.heading}</span>{posted}</div>;
  }
  return (
    <button className="week-row week-notice" type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
      <span className="week-title">{notice.heading}</span>
      <span className={open ? "week-notice-text" : "week-notice-text week-notice-clip"}>{notice.message}</span>
      {posted}
    </button>
  );
}

/** What coaches have posted: the newest, and the rest behind "2 more". */
export function Announcements({ notices, now }: { notices: WeekAnnouncement[]; now: Date }) {
  const [all, setAll] = useState(false);
  if (notices.length === 0) return null;
  const more = notices.length - 1;
  return (
    <section className="week-day">
      <h2 className="week-day-heading">Announcements</h2>
      <GroupedCard>
        {(all ? notices : notices.slice(0, 1)).map((n) => <Notice key={n.id} notice={n} now={now} />)}
      </GroupedCard>
      {more > 0 && (
        <button className="week-text-button week-more num" type="button" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? "Show only the newest" : `${more} more`}
        </button>
      )}
    </section>
  );
}
