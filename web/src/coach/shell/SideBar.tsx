import { Fragment, useEffect, useRef, useState } from "react";
import { NavLink } from "react-router-dom";
import { useNeedsYou } from "../needs/NeedsYouContext";
import { useVersion } from "../version/VersionContext";
import type { CoachColours } from "../version/coloursStore";
import { NavIcon, type NavIconName } from "./NavIcons";

export const NAV_ITEMS: { to: string; label: string; icon: NavIconName; end?: boolean; gapBefore?: boolean }[] = [
  { to: "/", label: "Needs you", icon: "needs", end: true },
  { to: "/calendar", label: "Calendar", icon: "calendar" },
  { to: "/boats", label: "Boats", icon: "boats" },
  { to: "/workouts", label: "Workouts", icon: "workouts" },
  { to: "/rowers", label: "Rowers", icon: "rowers" },
  { to: "/compare", label: "Compare", icon: "compare" },
  { to: "/announcements", label: "Announcements", icon: "announcements", gapBefore: true },
  { to: "/notepad", label: "Notepad", icon: "notepad" },
  { to: "/club", label: "Club", icon: "club" },
];

/** The new version's Club overview sits right under Needs you; the old version has no such page. */
export const OVERVIEW_ITEM: (typeof NAV_ITEMS)[number] = { to: "/club-overview", label: "Club overview", icon: "overview" };

const COLOUR_CHOICES: { value: CoachColours; label: string; title: string }[] = [
  { value: "a", label: "A", title: "App colours" },
  { value: "b", label: "B", title: "Warmer greys" },
];

/** The coach's side bar: full names when wide, icons only (names still read aloud) when narrow.
 * In the New version a narrow window also gets an "Open menu" toggle that opens the names over the content. */
export function SideBar({ name, clubName, wide }: { name: string; clubName: string | null; wide: boolean }) {
  const open = useNeedsYou().open?.length ?? 0;
  const { version, setVersion, colours, setColours } = useVersion();
  const isNew = version === "new";
  const [menuOpen, setMenuOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const overlay = isNew && !wide && menuOpen;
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
  const items = isNew ? [NAV_ITEMS[0], OVERVIEW_ITEM, ...NAV_ITEMS.slice(1)] : NAV_ITEMS;
  const navClass = (wide ? "coach-sidebar" : "coach-sidebar coach-sidebar-icons") + (overlay ? " coach-sidebar-open" : "");
  const bar = (
    <nav className={navClass} aria-label="Coach">
      {isNew && !wide && (
        <button ref={toggle} type="button" className="coach-menu-toggle" aria-label="Open menu" aria-expanded={menuOpen} title="Open menu" onClick={() => setMenuOpen((v) => !v)}>
          <NavIcon name="menu" />
        </button>
      )}
      {showNames && (
        <div className="coach-sidebar-brand">
          {isNew ? (
            <div className="coach-sidebar-title">{clubName ?? "Rowing Pals"}</div>
          ) : (
            <>
              <div className="coach-sidebar-title">Rowing Pals</div>
              {clubName && <div className="coach-sidebar-subtitle">Coach · {clubName}</div>}
            </>
          )}
        </div>
      )}
      {items.map((item) => (
        <Fragment key={item.to}>
          {isNew && item.gapBefore && (showNames ? <div className="coach-nav-group">Club</div> : <div className="coach-nav-sep" aria-hidden="true" />)}
          <NavLink to={item.to} end={item.end} className={item.gapBefore && !isNew ? "coach-nav coach-nav-gap" : "coach-nav"} title={showNames ? undefined : item.label} onClick={overlay ? closeMenu : undefined}>
            <NavIcon name={item.icon} />
            <span className={labelClass}>{item.label}</span>
            {item.to === "/" && open > 0 && (
              <span className="coach-nav-badge num" aria-label={`${open} open`}>{open}</span>
            )}
          </NavLink>
        </Fragment>
      ))}
      <button type="button" role="switch" aria-label="New version" aria-checked={isNew} className="coach-version-switch" title={showNames ? undefined : "New version"} onClick={() => setVersion(isNew ? "old" : "new")}>
        <span className={labelClass}>New version</span>
        <span className="coach-version-pill">{isNew ? "New" : "Old"}</span>
      </button>
      {isNew && (
        <div className="coach-colours" role="radiogroup" aria-label="Colours">
          <span className={showNames ? "coach-colours-label" : "coach-colours-label coach-visually-hidden"}>Colours</span>
          {COLOUR_CHOICES.map((c) => (
            <button key={c.value} type="button" role="radio" aria-checked={colours === c.value} aria-label={c.label} title={c.title} className="coach-colours-seg" onClick={() => setColours(c.value)}>
              {c.label}
            </button>
          ))}
        </div>
      )}
      <NavLink to="/profile" className="coach-nav coach-nav-foot" title={showNames ? undefined : name} onClick={overlay ? closeMenu : undefined}>
        <span className="coach-avatar" aria-hidden="true">
          {name.slice(0, 1).toUpperCase()}
        </span>
        <span className={labelClass}>{name}</span>
      </NavLink>
    </nav>
  );
  if (!(isNew && !wide)) return bar;
  return (
    <div className="coach-sidebar-slot">
      {overlay && <div className="coach-sidebar-scrim" aria-hidden="true" onClick={closeMenu} />}
      {bar}
    </div>
  );
}
