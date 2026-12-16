import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { dayLabel } from "../rules/calendarRules";
import { withWeekQuery } from "../shared/coachFilter";
import { CalIcon, type CalIconName } from "./CalIcons";
import { links } from "./calendarLinks";

interface Item { icon: CalIconName; title: string; detail: string; to: (day: Date) => string }

const GROUPS: { title: string; items: Item[] }[] = [
  {
    title: "Session",
    items: [
      { icon: "boat", title: "Outing", detail: "On the water. Rowers say if they can come, then you crew the boats.", to: (d) => links.newOuting(d) },
      { icon: "stopwatch", title: "Erg session", detail: "Pieces on the erg, with target splits.", to: (d) => links.newErg(d) },
      { icon: "dumbbell", title: "Gym session", detail: "Weights or circuits, with the exercises.", to: (d) => links.newPractice(d, "weights") },
    ],
  },
  {
    title: "Event",
    items: [
      { icon: "flag", title: "Race", detail: "Rowers say if they can race.", to: (d) => links.newEvent(d, "race") },
      { icon: "clock", title: "Other event", detail: "A land talk, yoga, a meeting or a social.", to: (d) => links.newEvent(d, "event") },
    ],
  },
];

/** Add on a day of the coach's Calendar (decision 130): a session (outing, erg, gym) or an event (race, other). Each opens
 * its form. Announcements, challenges and club test days have New buttons on their own pages. */
export function AddMenu({ day, primary = false, compact = false, opens = "left", copy }: {
  day: Date; primary?: boolean;
  /** Just a + (each day of the week has one); its name says the day. */
  compact?: boolean;
  /** Which way the menu reaches from the button: it must stay in the window. */
  opens?: "left" | "right";
  /** Copy last week (decision 133), when it can be offered. */
  copy?: { detail: string; onChoose: () => void };
}) {
  const { search } = useLocation();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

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
        ref={button} type="button" className={compact ? "cal-add-day" : primary ? "cal-pill-button d-primary" : "cal-pill-button"}
        aria-label={compact ? `Add to ${dayLabel(day)}` : undefined} title={compact ? `Add to ${dayLabel(day)}` : undefined}
        aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}
      >
        <CalIcon name="plus" />
        {!compact && "Add"}
      </button>
      {open && (
        <div className={opens === "right" ? "cal-menu cal-menu-right" : "cal-menu"} role="menu" aria-label={`Add to ${dayLabel(day)}`}>
          <p className="cal-menu-heading num">Add to {dayLabel(day)}</p>
          {GROUPS.map((g) => (
            <div key={g.title} className="cal-menu-group" role="group" aria-label={g.title}>
              <p className="cal-menu-label" aria-hidden="true">{g.title}</p>
              {g.items.map((k) => (
                <Link key={k.title} className="cal-menu-item" role="menuitem" to={withWeekQuery(k.to(day), search)} onClick={() => setOpen(false)}>
                  <CalIcon name={k.icon} className="cal-menu-icon" />
                  <span className="cal-menu-text">
                    <span className="cal-menu-title">{k.title}</span>
                    <span className="cal-menu-detail">{k.detail}</span>
                  </span>
                  <CalIcon name="chevronRight" className="cal-icon" />
                </Link>
              ))}
            </div>
          ))}
          {copy && (
            <div className="cal-menu-group" role="group" aria-label="Week">
              <p className="cal-menu-label" aria-hidden="true">Week</p>
              <button type="button" className="cal-menu-item" role="menuitem" onClick={() => {
                // The keyboard comes back here when the box closes: this item will be gone.
                button.current?.focus();
                setOpen(false);
                copy.onChoose();
              }}>
                <CalIcon name="calendar" className="cal-menu-icon" />
                <span className="cal-menu-text">
                  <span className="cal-menu-title">Copy last week</span>
                  <span className="cal-menu-detail num">{copy.detail}</span>
                </span>
                <CalIcon name="chevronRight" className="cal-icon" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
