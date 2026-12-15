import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { PANEL_OVERLAY_PX, PANEL_STACK_PX } from "../tokens";
import { useDialog } from "../shared/useDialog";
import { useWindowWidth } from "./useWindowWidth";

/** A list with a panel beside it (wide), under it (medium) or over the page as a dialog (narrow). The panel keeps its place
 *  in the tree at every width, so turning an iPad or resizing the window never loses what is typed in it. */
export function ListPanel({ list, panel, panelLabel, onClose }: { list: ReactNode; panel: ReactNode | null; panelLabel: string; onClose: () => void }) {
  const width = useWindowWidth();
  const root = useRef<HTMLDivElement>(null);
  const over = width < PANEL_OVERLAY_PX;
  const mode = panel == null ? "list-panel-single" : over ? "list-panel-overlay-mode" : width >= PANEL_STACK_PX ? "list-panel-side" : "list-panel-stack";
  return (
    <div className={`list-panel ${mode}`}>
      <div className="list-panel-list">{list}</div>
      {panel != null && (
        <div
          ref={root} className={over ? "list-panel-overlay" : "list-panel-panel"}
          role={over ? "dialog" : undefined} aria-modal={over || undefined} aria-label={over ? panelLabel : undefined}
        >
          {over && <OverlayControls root={root} onClose={onClose} />}
          {panel}
        </div>
      )}
    </div>
  );
}

/** What the panel needs while it is over the page: the dialog's keys and focus, the browser's back, and a Back button. */
function OverlayControls({ root, onClose }: { root: RefObject<HTMLDivElement | null>; onClose: () => void }) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  // Someone already typing in the panel as the window narrows stays where they are.
  const inUse = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const active = document.activeElement as HTMLElement | null;
    inUse.current = active && root.current?.contains(active) ? active : null;
  }, [root]);
  useDialog(root, onClose, { initial: inUse });

  // The browser's back closes the panel: opening adds a history entry for it to take. Any other close (Escape, the Back
  // button, the window widening) pops that entry itself. The pop waits a tick so StrictMode's re-run reuses the entry.
  const poppedByBrowser = useRef(false);
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (pending.current != null) {
      clearTimeout(pending.current);
      pending.current = null;
    } else {
      window.history.pushState({ ...window.history.state, listPanel: true }, "");
    }
    poppedByBrowser.current = false;
    const onPop = () => {
      poppedByBrowser.current = true;
      closeRef.current();
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      if (poppedByBrowser.current) return;
      pending.current = setTimeout(() => {
        pending.current = null;
        if (window.history.state?.listPanel) window.history.back();
      }, 0);
    };
  }, []);

  return <button type="button" className="list-panel-back" onClick={onClose}>Back</button>;
}
