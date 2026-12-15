import { Fragment, useEffect, useRef, useState } from "react";
import { NavLink } from "react-router-dom";
import { useNeedsYou } from "../needs/NeedsYouContext";
import { NavIcon, type NavIconName } from "./NavIcons";

export const NAV_ITEMS: { to: string; label: string; icon: NavIconName; end?: boolean; gapBefore?: boolean }[] = [
  { to: "/", label: "This week", icon: "needs", end: true },
  { to: "/club-overview", label: "Club overview", icon: "overview" },
  { to: "/calendar", label: "Calendar", icon: "calendar" },
  { to: "/boats", label: "Boats", icon: "boat" },
  { to: "/workouts", label: "Erg sessions", icon: "stopwatch" },
  { to: "/rowers", label: "Rowers", icon: "people" },
  { to: "/compare", label: "Compare", icon: "rankings" },
  { to: "/announcements", label: "Announcements", icon: "megaphone", gapBefore: true },
  { to: "/notepad", label: "Notepad", icon: "pencil" },
  { to: "/club", label: "Club", icon: "club" },
];

/** The coach's side bar: full names when wide, icons only (names still read aloud) when narrow.
 * A narrow window also gets an "Open menu" toggle that opens the names over the content. */
export function SideBar({ name, clubName, wide }: { name: string; clubName: string | null; wide: boolean }) {
  const open = useNeedsYou().open?.length ?? 0;
  const [menuOpen, setMenuOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const overlay = !wide && menuOpen;
  useEffect(() => {
    if (!overlay) return;
    // Escape closes the menu and gives focus back to its toggle, unless something inside (a chip menu) already handled it.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      setMenuOpen(false);
      toggle.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [overlay]);
  useEffect(() => {
    if (wide) setMenuOpen(false);
  }, [wide]);
  const showNames = wide || overlay;
  const labelClass = showNames ? "coach-nav-label" : "coach-nav-label coach-visually-hidden";
  const closeMenu = () => setMenuOpen(false);
  const navClass = (wide ? "coach-sidebar" : "coach-sidebar coach-sidebar-icons") + (overlay ? " coach-sidebar-open" : "");
  const bar = (
    <nav className={navClass} aria-label="Coach">
      {!wide && (
        <button ref={toggle} type="button" className="coach-menu-toggle" aria-label="Open menu" aria-expanded={menuOpen} title="Open menu" onClick={() => setMenuOpen((v) => !v)}>
          <NavIcon name="menu" />
        </button>
      )}
      {showNames && (
        <div className="coach-sidebar-brand">
          <div className="coach-sidebar-title">{clubName ?? "Rowing Pals"}</div>
        </div>
      )}
      {NAV_ITEMS.map((item) => (
        <Fragment key={item.to}>
          {item.gapBefore && (showNames ? <div className="coach-nav-group">Club</div> : <div className="coach-nav-sep" aria-hidden="true" />)}
          <NavLink to={item.to} end={item.end} className="coach-nav" title={showNames ? undefined : item.label} onClick={overlay ? closeMenu : undefined}>
            <NavIcon name={item.icon} />
            <span className={labelClass}>{item.label}</span>
            {item.to === "/" && open > 0 && (
              <span className="coach-nav-badge num" aria-label={`${open} open`}>{open}</span>
            )}
          </NavLink>
        </Fragment>
      ))}
      <NavLink to="/profile" className="coach-nav coach-nav-foot" title={showNames ? undefined : name} onClick={overlay ? closeMenu : undefined}>
        <span className="coach-avatar" aria-hidden="true">
          {name.slice(0, 1).toUpperCase()}
        </span>
        <span className={labelClass}>{name}</span>
      </NavLink>
    </nav>
  );
  if (wide) return bar;
  return (
    <div className="coach-sidebar-slot">
      {overlay && <div className="coach-sidebar-scrim" aria-hidden="true" onClick={closeMenu} />}
      {bar}
    </div>
  );
}
