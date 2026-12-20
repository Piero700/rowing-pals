import { Fragment, useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { useFilterPath } from "../shared/useCoachFilter";
import { useNeedsDoing } from "../needs/NeedsYouContext";
import { usePaymentsAccess } from "../payments/usePaymentsAccess";
import { NavIcon, type NavIconName } from "./NavIcons";
import type { StaffAccess } from "../gate/coachGate";

/** What a club admin or safety officer who isn't a coach sees (decision 137). */
const LIMITED_ITEMS: Record<StaffAccess, ReadonlySet<string>> = { admin: new Set(["/payments", "/club"]), safety: new Set(["/club"]) };

export const NAV_ITEMS: {
  to: string; label: string; icon: NavIconName; gapBefore?: boolean; /** The addresses it is lit on. */ on: RegExp;
  /** Shown only to the club's owners, co-owners and admins, once the club-management migration has run (decision 137). */
  adminsOnly?: boolean;
}[] = [
  { to: "/", label: "This week", icon: "calendar", on: /^\/($|session\/(?!erg\/)|calendar(?!\/attendance))/ },
  { to: "/rowers", label: "Rowers", icon: "people", on: /^\/(rowers|compare|calendar\/attendance)/ },
  { to: "/boats", label: "Boats", icon: "boat", on: /^\/boats/ },
  { to: "/workouts", label: "Sessions & results", icon: "stopwatch", on: /^\/(workouts|session\/erg)/ },
  { to: "/races", label: "Races", icon: "flag", on: /^\/races/ },
  { to: "/announcements", label: "Announcements", icon: "megaphone", gapBefore: true, on: /^\/announcements/ },
  { to: "/payments", label: "Payments", icon: "payments", adminsOnly: true, on: /^\/payments/ },
  { to: "/club", label: "Club", icon: "club", on: /^\/(club|challenges)/ },
];

/** The coach's side bar: full names when wide, icons only (names still read aloud) when narrow.
 * A narrow window also gets an "Open menu" toggle that opens the names over the content. */
export function SideBar({ name, clubName, wide, clubId = null, limited = null }: { name: string; clubName: string | null; wide: boolean; clubId?: string | null; limited?: StaffAccess | null }) {
  const open = useNeedsDoing().doing?.open.length ?? 0;
  const { admin } = usePaymentsAccess(clubId);
  const items = NAV_ITEMS.filter((item) => (!item.adminsOnly || admin) && (!limited || LIMITED_ITEMS[limited].has(item.to)));
  const { pathname } = useLocation();
  const keepFilter = useFilterPath();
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
      {items.map((item) => (
        <Fragment key={item.to}>
          {item.gapBefore && (showNames ? <div className="coach-nav-group">Club</div> : <div className="coach-nav-sep" aria-hidden="true" />)}
          {/* This week keeps the filter, so the number beside it is the number the page opens with. */}
          <Link
            to={item.to === "/" ? keepFilter("/") : item.to} className={item.on.test(pathname) ? "coach-nav active" : "coach-nav"}
            aria-current={item.on.test(pathname) ? "page" : undefined} title={showNames ? undefined : item.label} onClick={overlay ? closeMenu : undefined}
          >
            <NavIcon name={item.icon} />
            <span className={labelClass}>{item.label}</span>
            {item.to === "/" && open > 0 && (
              <span className="coach-nav-badge num" aria-label={`${open} to do`}>{open}</span>
            )}
          </Link>
        </Fragment>
      ))}
      {/* A plain link, as Coach tools on /go is: the rower page is a separate build, so the browser loads it afresh. */}
      <a href="/go/" className="coach-nav coach-nav-foot" title={showNames ? undefined : "Rower page"}>
        <NavIcon name="switchMode" />
        <span className={labelClass}>Rower page</span>
      </a>
      <NavLink to="/profile" className="coach-nav" title={showNames ? undefined : name} onClick={overlay ? closeMenu : undefined}>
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
