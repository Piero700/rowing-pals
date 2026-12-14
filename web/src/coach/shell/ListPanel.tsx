import { useEffect, useRef, type ReactNode } from "react";
import { PANEL_OVERLAY_PX, PANEL_STACK_PX } from "../tokens";
import { useDialog } from "../shared/useDialog";
import { useWindowWidth } from "./useWindowWidth";

/** A list with a panel beside it (wide), under it (medium) or over the page as a dialog (narrow). */
export function ListPanel({ list, panel, panelLabel, onClose }: { list: ReactNode; panel: ReactNode | null; panelLabel: string; onClose: () => void }) {
  const width = useWindowWidth();
  if (panel == null) return <div className="list-panel list-panel-single"><div className="list-panel-list">{list}</div></div>;
  if (width >= PANEL_OVERLAY_PX) {
    const mode = width >= PANEL_STACK_PX ? "list-panel-side" : "list-panel-stack";
    return (
      <div className={"list-panel " + mode}>
        <div className="list-panel-list">{list}</div>
        <div className="list-panel-panel">{panel}</div>
      </div>
    );
  }
  return (
    <div className="list-panel list-panel-overlay-mode">
      <div className="list-panel-list">{list}</div>
      <PanelOverlay label={panelLabel} onClose={onClose}>{panel}</PanelOverlay>
    </div>
  );
}

function PanelOverlay({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useDialog(root, onClose);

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

  return (
    <div className="list-panel-overlay" role="dialog" aria-modal="true" aria-label={label} ref={root}>
      <button type="button" className="list-panel-back" onClick={onClose}>Back</button>
      {children}
    </div>
  );
}
