import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { dayLabel } from "../rules/calendarRules";
import { CalIcon, type CalIconName } from "./CalIcons";
import { links } from "./calendarLinks";

const KINDS: { icon: CalIconName; title: string; detail: string; to: (day: Date) => string }[] = [
  { icon: "calendar", title: "Session", detail: "A time and place for squads. Can repeat every week, and rowers say if they can come.", to: (d) => links.newPractice(d, "practice") },
  { icon: "dumbbell", title: "Gym session", detail: "In the gym: a time and place, and the exercises with sets, reps and loads. Rowers say if they can come.", to: (d) => links.newPractice(d, "weights") },
  { icon: "dumbbell", title: "Mixed gym session", detail: "Circuits: erg pieces and exercises in order, repeated for a number of rounds. Rowers say if they can come.", to: (d) => links.newPractice(d, "mixed") },
  { icon: "megaphone", title: "Announcement", detail: "A notice for every rower. Its heading sits at the top of their Feed; they open it to read the rest.", to: () => "/announcements/new" },
  { icon: "rankings", title: "Challenge", detail: "A personal target, a club total or squad against squad, on erg metres between two days. It shows in Rankings and on rowers’ Feeds.", to: () => "/challenges/new" },
  { icon: "flag", title: "Club test day", detail: "One piece rowed between two days, like a club 2k day. Everyone’s best goes on one board.", to: () => "/challenges/event/new" },
  { icon: "stopwatch", title: "Erg session", detail: "Pieces on the erg, with target splits.", to: (d) => links.newWorkout(d) },
  { icon: "boat", title: "Outing", detail: "The plan, then crew the boats from who’s available.", to: (d) => links.newWaterSession(d) },
  { icon: "flag", title: "Race", detail: "Rowers say if they can race. Crew the boats when you know.", to: (d) => links.newEvent(d, "race") },
  { icon: "clock", title: "Other event", detail: "A meeting, social or kit day. Shows in everyone’s calendar.", to: (d) => links.newEvent(d, "event") },
];

/** Add on a day of the coach's Calendar (CoachCalendarAdd; decisions 68, 116): a practice, a weights or mixed session, an announcement, a challenge, an erg event, a land
 * session, a water session, a race or regatta, or another event. Each leads to its editor. */
export function AddMenu({ day, primary = false, compact = false, opens = "left" }: {
  day: Date; primary?: boolean;
  /** Just a + (each day of the week has one); its name says the day. */
  compact?: boolean;
  /** Which way the menu reaches from the button: it must stay in the window. */
  opens?: "left" | "right";
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const outside = (e: MouseEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", key);
    document.addEventListener("mousedown", outside);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("mousedown", outside);
    };
  }, [open]);

  return (
    <div className="cal-add" ref={root}>
      <button
        type="button" className={compact ? "cal-add-day" : primary ? "cal-pill-button d-primary" : "cal-pill-button"}
        aria-label={compact ? `Add to ${dayLabel(day)}` : undefined} title={compact ? `Add to ${dayLabel(day)}` : undefined}
        aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}
      >
        <CalIcon name="plus" />
        {!compact && "Add"}
      </button>
      {open && (
        <div className={opens === "right" ? "cal-menu cal-menu-right" : "cal-menu"} role="menu" aria-label={`Add to ${dayLabel(day)}`}>
          <p className="cal-menu-heading num">Add to {dayLabel(day)}</p>
          {KINDS.map((k) => (
            <Link key={k.title} className="cal-menu-item" role="menuitem" to={k.to(day)} onClick={() => setOpen(false)}>
              <CalIcon name={k.icon} className="cal-menu-icon" />
              <span className="cal-menu-text">
                <span className="cal-menu-title">{k.title}</span>
                <span className="cal-menu-detail">{k.detail}</span>
              </span>
              <CalIcon name="chevronRight" className="cal-icon" />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
