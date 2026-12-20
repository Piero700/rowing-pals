import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { COLUMN_NAMES, ROSTER_COLUMNS, type RosterColumn } from "./rosterTable";

/** "Columns": a menu of the table's columns to show or hide. It stays open while the coach picks; Escape or a click
 *  outside closes it. The rower's name always shows. */
export function ColumnsMenu({ hidden, onChange, available = ROSTER_COLUMNS }: {
  hidden: ReadonlySet<RosterColumn>;
  onChange: (hidden: Set<RosterColumn>) => void;
  /** The columns there is something for (safety ones once the database has them). */
  available?: readonly RosterColumn[];
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", outside);
    menu.current?.querySelector<HTMLElement>('[role="menuitemcheckbox"]')?.focus();
    return () => document.removeEventListener("mousedown", outside);
  }, [open]);

  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
      button.current?.focus();
    } else if (e.key === "Tab") setOpen(false);
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const items = [...(menu.current?.querySelectorAll<HTMLElement>('[role="menuitemcheckbox"]') ?? [])];
      const at = items.indexOf(document.activeElement as HTMLElement);
      items[(at + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
    }
  };
  const hiddenCount = available.filter((c) => hidden.has(c)).length;
  const toggle = (column: RosterColumn) => {
    const next = new Set(hidden);
    if (!next.delete(column)) next.add(column);
    onChange(next);
  };

  return (
    <div className="cf-chip-wrap rt-columns" ref={wrap}>
      <button ref={button} type="button" className="cal-head-button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {hiddenCount === 0 ? "Columns" : `Columns · ${hiddenCount} hidden`}
      </button>
      {open && (
        <div className="cf-menu" role="menu" aria-label="Columns" ref={menu} onKeyDown={onKey}>
          {available.filter((c) => c !== "name").map((c) => (
            <button key={c} type="button" role="menuitemcheckbox" aria-checked={!hidden.has(c)} className="cf-menu-item" tabIndex={-1} onClick={() => toggle(c)}>
              <span className="rt-check" aria-hidden="true">{hidden.has(c) ? "" : "✓"}</span>{COLUMN_NAMES[c]}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
