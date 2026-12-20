import { useEffect, useRef, useState, type KeyboardEvent } from "react";

/** ⋯ on a person's row: a small menu (Not yet, Part paid, Waived, Undo). Escape or a click outside closes it, and the
 *  keyboard moves through it with the arrows, as the filter chips' menus do. */
export function RowMenu({ label, items, disabled, onPick }: {
  /** "More for Eve Elm". */
  label: string;
  items: { id: string; label: string }[];
  disabled?: boolean;
  onPick: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (e: MouseEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", outside);
    menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    return () => document.removeEventListener("mousedown", outside);
  }, [open]);

  if (items.length === 0) return null;
  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  const onKey = (e: KeyboardEvent) => {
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
    const all = [...(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
    const at = all.indexOf(document.activeElement as HTMLElement);
    all[(at + (e.key === "ArrowDown" ? 1 : -1) + all.length) % all.length]?.focus();
  };

  return (
    <div className="pay-menu-wrap" ref={wrap}>
      <button ref={button} type="button" className="pay-more" aria-label={label} title={label} aria-haspopup="menu" aria-expanded={open}
        disabled={disabled} onClick={() => setOpen((o) => !o)}>
        <span aria-hidden="true">⋯</span>
      </button>
      {open && (
        <div className="cf-menu" role="menu" aria-label={label} ref={menu} onKeyDown={onKey}>
          {items.map((item) => (
            <button key={item.id} type="button" role="menuitem" className="cf-menu-item" tabIndex={-1} onClick={() => {
              close();
              onPick(item.id);
            }}>
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
