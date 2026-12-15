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

/** The coach's side bar: full names when wide, icons only (names still read aloud) when narrow. */
export function SideBar({ name, clubName, wide }: { name: string; clubName: string | null; wide: boolean }) {
  const open = useNeedsYou().open?.length ?? 0;
  const { version, setVersion, colours, setColours } = useVersion();
  const isNew = version === "new";
  const labelClass = wide ? "coach-nav-label" : "coach-nav-label coach-visually-hidden";
  return (
    <nav className={wide ? "coach-sidebar" : "coach-sidebar coach-sidebar-icons"} aria-label="Coach">
      {wide && (
        <div className="coach-sidebar-brand">
          <div className="coach-sidebar-title">Rowing Pals</div>
          {clubName && <div className="coach-sidebar-subtitle">Coach · {clubName}</div>}
        </div>
      )}
      {(isNew ? [NAV_ITEMS[0], OVERVIEW_ITEM, ...NAV_ITEMS.slice(1)] : NAV_ITEMS).map((item) => (
        <NavLink key={item.to} to={item.to} end={item.end} className={item.gapBefore ? "coach-nav coach-nav-gap" : "coach-nav"} title={wide ? undefined : item.label}>
          <NavIcon name={item.icon} />
          <span className={labelClass}>{item.label}</span>
          {item.to === "/" && open > 0 && (
            <span className="coach-nav-badge num" aria-label={`${open} open`}>{open}</span>
          )}
        </NavLink>
      ))}
      <button type="button" role="switch" aria-label="New version" aria-checked={isNew} className="coach-version-switch" title={wide ? undefined : "New version"} onClick={() => setVersion(isNew ? "old" : "new")}>
        <span className={labelClass}>New version</span>
        <span className="coach-version-pill">{isNew ? "New" : "Old"}</span>
      </button>
      {isNew && (
        <div className="coach-colours" role="radiogroup" aria-label="Colours">
          <span className={wide ? "coach-colours-label" : "coach-colours-label coach-visually-hidden"}>Colours</span>
          {COLOUR_CHOICES.map((c) => (
            <button key={c.value} type="button" role="radio" aria-checked={colours === c.value} aria-label={c.label} title={c.title} className="coach-colours-seg" onClick={() => setColours(c.value)}>
              {c.label}
            </button>
          ))}
        </div>
      )}
      <NavLink to="/profile" className="coach-nav coach-nav-foot" title={wide ? undefined : name}>
        <span className="coach-avatar" aria-hidden="true">
          {name.slice(0, 1).toUpperCase()}
        </span>
        <span className={labelClass}>{name}</span>
      </NavLink>
    </nav>
  );
}
