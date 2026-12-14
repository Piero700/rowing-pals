import { useEffect, useRef, type RefObject } from "react";

const FOCUSABLE = "a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])";

/** What a dialog over the page needs: focus moves in when it opens (to `initial`, else the first control) and back to
 * what opened it when it closes; Tab stays inside; Escape closes unless `busy`. While `active` is false (a question
 * is open over it) the dialog hears nothing, so Escape closes only the question. */
export function useDialog(root: RefObject<HTMLElement | null>, onClose: () => void, options: { busy?: boolean; active?: boolean; initial?: RefObject<HTMLElement | null> } = {}): void {
  const { busy = false, active = true, initial } = options;
  const busyRef = useRef(busy);
  busyRef.current = busy;
  const activeRef = useRef(active);
  activeRef.current = active;
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    (initial?.current ?? root.current?.querySelector<HTMLElement>(FOCUSABLE))?.focus();
    return () => {
      if (opener && opener.isConnected) opener.focus();
    };
    // Focus moves once, when the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!activeRef.current) return;
      if (e.key === "Escape") {
        e.preventDefault();
        if (!busyRef.current) closeRef.current();
        return;
      }
      if (e.key !== "Tab" || !root.current) return;
      const items = [...root.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const current = document.activeElement;
      const inside = root.current.contains(current);
      if (e.shiftKey && (current === first || !inside)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (current === last || !inside)) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [root]);
}
