import { NavLink } from "react-router-dom";

export const NAV_ITEMS = [
  { to: "/", label: "Needs you", end: true },
  { to: "/calendar", label: "Calendar" },
  { to: "/boats", label: "Boats" },
  { to: "/workouts", label: "Workouts" },
  { to: "/rowers", label: "Rowers" },
  { to: "/compare", label: "Compare" },
  { to: "/announcements", label: "Announcements" },
  { to: "/notepad", label: "Notepad" },
  { to: "/club", label: "Club" },
];

/** The coach's side bar: full names when wide, initials only (names still read aloud) when narrow. */
export function SideBar({ name, wide }: { name: string; wide: boolean }) {
  return (
    <nav className={wide ? "coach-sidebar" : "coach-sidebar coach-sidebar-icons"} aria-label="Coach">
      <div className="coach-sidebar-brand">{wide ? "Rowing Pals" : "RP"}</div>
      {NAV_ITEMS.map((item) => (
        <NavLink key={item.to} to={item.to} end={item.end} className="coach-nav">
          <span className="coach-nav-icon" aria-hidden="true">
            {item.label[0]}
          </span>
          <span className={wide ? "coach-nav-label" : "coach-nav-label coach-visually-hidden"}>{item.label}</span>
        </NavLink>
      ))}
      <NavLink to="/profile" className="coach-nav coach-nav-foot">
        <span className="coach-nav-icon" aria-hidden="true">
          {name.slice(0, 1).toUpperCase()}
        </span>
        <span className={wide ? "coach-nav-label" : "coach-nav-label coach-visually-hidden"}>{name}</span>
      </NavLink>
    </nav>
  );
}
