import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Link } from "react-router-dom";
import { useVersion } from "../version/VersionContext";
import { needsPrompt, resolveFilter, type CoachFilter } from "./coachFilter";
import { LoadError } from "./LoadError";
import type { Named } from "./useCoachingTeam";

/** "Coach: All / Me / <names>" and "Squad: All / <names>" in a page's header (decision 125). When a coach is picked
 * and no squad has a coach yet, a line says where to set that up instead of leaving the filter doing nothing.
 * The Old version shows two selects; the New version shows the same choices as chips, each opening a small menu. */
export function CoachFilterBar(
  { filter, onChange, coaches, squads, squadCoaches, myId, loaded, error, onRetry, notes = true }:
  {
    error?: string | null; onRetry?: () => void; filter: CoachFilter; onChange: (f: CoachFilter) => void; coaches: Named[]; squads: Named[];
    squadCoaches: Map<string, string[]>; myId: string; loaded: boolean;
    /** false: the load error and the squads prompt are left out, for the page to show with `CoachFilterNotes` (the
     * Calendar's one-line toolbar puts them on their own line below it). */
    notes?: boolean;
  },
) {
  const isNewVersion = useVersion().version === "new";
  // An address naming a coach or squad that is gone reads as All once the lists are known.
  const { coach, squad } = resolveFilter(filter, coaches.map((c) => c.id), squads.map((x) => x.id), loaded, myId);
  const coachOptions: Named[] = [{ id: "all", name: "All" }, { id: "me", name: "Me" }, ...coaches.filter((c) => c.id !== myId)];
  const squadOptions: Named[] = [{ id: "all", name: "All" }, ...squads];
  return (
    <div className="cf-bar">
      {isNewVersion ? (
        <>
          <FilterChip label="Coach" value={coach} options={coachOptions} onPick={(id) => onChange({ ...filter, coach: id })} />
          <FilterChip label="Squad" value={squad} options={squadOptions} onPick={(id) => onChange({ ...filter, squad: id })} />
        </>
      ) : (
        <>
          <label className="cmp-field">
            <span className="cmp-field-label">Coach</span>
            <select className="cmp-select" value={coach} onChange={(e) => onChange({ ...filter, coach: e.target.value })}>
              {coachOptions.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className="cmp-field">
            <span className="cmp-field-label">Squad</span>
            <select className="cmp-select" value={squad} onChange={(e) => onChange({ ...filter, squad: e.target.value })}>
              {squadOptions.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
        </>
      )}
      {notes && <CoachFilterNotes filter={filter} coaches={coaches} squads={squads} squadCoaches={squadCoaches} myId={myId} loaded={loaded} error={error} onRetry={onRetry} />}
    </div>
  );
}

/** The filter's load error and its "Pick the squads you coach" prompt, which `CoachFilterBar` shows after its controls
 * unless a page places them itself. */
export function CoachFilterNotes(
  { filter, coaches, squads, squadCoaches, myId, loaded, error, onRetry }:
  { error?: string | null; onRetry?: () => void; filter: CoachFilter; coaches: Named[]; squads: Named[]; squadCoaches: Map<string, string[]>; myId: string; loaded: boolean },
) {
  const { coach } = resolveFilter(filter, coaches.map((c) => c.id), squads.map((x) => x.id), loaded, myId);
  return (
    <>
      {error && <LoadError what="coaches and squads" detail={error} onRetry={onRetry ?? (() => {})} />}
      {loaded && needsPrompt({ ...filter, coach }, squadCoaches) && (
        <p className="cal-note cf-prompt">Pick the squads you coach in <Link to="/club#squads">Club → Squads</Link></p>
      )}
    </>
  );
}

/** One New-version filter chip: "Squad: All" (dashed, unset) or "Squad: Seniors" with a clear button. Clicking it opens
 * a menu of the same choices the select had; Escape or a click outside closes it. */
function FilterChip({ label, value, options, onPick }: { label: string; value: string; options: Named[]; onPick: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const chip = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const picked = options.find((o) => o.id === value) ?? options[0];
  const isSet = value !== "all";

  useEffect(() => {
    if (!open) return;
    const outside = (e: MouseEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", outside);
    menu.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
    return () => document.removeEventListener("mousedown", outside);
  }, [open]);

  const close = () => {
    setOpen(false);
    chip.current?.focus();
  };
  const pick = (id: string) => {
    onPick(id);
    close();
  };
  const onMenuKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      close();
      return;
    }
    if (e.key === "Tab") {
      setOpen(false);
      return;
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const items = [...(menu.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? [])];
    const at = items.indexOf(document.activeElement as HTMLElement);
    const next = (at + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
    items[next]?.focus();
  };

  return (
    <div className="cf-chip-wrap" ref={wrap}>
      <div className={isSet ? "cf-chip cf-chip-set" : "cf-chip"}>
        <button
          ref={chip}
          type="button"
          className="cf-chip-button"
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          <span className="cf-chip-text">{label}: {picked.name}</span>
        </button>
        {isSet && (
          <button type="button" className="cf-chip-clear" aria-label={`Clear ${label.toLowerCase()}`} onClick={() => { onPick("all"); chip.current?.focus(); }}>
            <span aria-hidden="true">×</span>
          </button>
        )}
      </div>
      {open && (
        <div className="cf-menu" role="menu" aria-label={label} ref={menu} onKeyDown={onMenuKey}>
          {options.map((o) => (
            <button
              key={o.id}
              type="button"
              role="menuitemradio"
              aria-checked={o.id === value}
              className="cf-menu-item"
              tabIndex={-1}
              onClick={() => pick(o.id)}
            >
              <span className="cf-chip-text">{o.name}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
