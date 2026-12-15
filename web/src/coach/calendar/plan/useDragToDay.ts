import { useEffect, useRef, useState } from "react";
import { parseDay } from "../../rules/calendarRules";

/** A mouse drags once it has moved this far; a finger after being held this long without moving (it scrolls otherwise). */
const MOUSE_SLOP = 6;
const HOLD_MS = 400;
const FINGER_SLOP = 10;
/** Near the top or bottom of the window the page scrolls under a drag. */
const EDGE = 64;
const SCROLL_STEP = 12;
/** How long after a finger lets go its click can still come. A mouse's comes at once. */
const LATE_CLICK_MS = 400;

export interface Dragging {
  id: string;
  x: number;
  y: number;
  /** The day under the pointer it can go to ("YYYY-MM-DD"), or null. */
  over: string | null;
}

const scrollerOf = (el: Element | null): Element => {
  for (let e = el; e; e = e.parentElement) {
    const style = getComputedStyle(e);
    if (/(auto|scroll)/.test(style.overflowY) && e.scrollHeight > e.clientHeight) return e;
  }
  return document.scrollingElement ?? document.documentElement;
};

/** Dragging a session to another day of the week (decision 133). Sessions carry `data-session` and days `data-drop-day`
 * inside `el`, the element itself, since the page takes it away and puts it back. A drag never counts as a click, and Escape lets go. Move to… on the session does the same without a drag. */
export function useDragToDay(el: HTMLElement | null, options: {
  enabled: boolean;
  canMove: (id: string) => boolean;
  canDrop: (id: string, day: Date) => boolean;
  onDrop: (id: string, day: Date) => void;
}): Dragging | null {
  const [dragging, setDragging] = useState<Dragging | null>(null);
  const latest = useRef(options);
  latest.current = options;

  useEffect(() => {
    if (!el || !options.enabled) return;
    let start: { id: string; pointer: number; x: number; y: number; touch: boolean; timer?: ReturnType<typeof setTimeout> } | null = null;
    let drag: Dragging | null = null;
    /** Escape let go with the button still down: the click that follows isn't one either. */
    let escaped: { pointer: number; touch: boolean } | null = null;
    let frame = 0;
    let scroller: Element | null = null;

    const show = (next: Dragging | null) => {
      drag = next;
      setDragging(next);
    };
    const dayUnder = (id: string, x: number, y: number): string | null => {
      const found = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-drop-day]");
      const text = found && el.contains(found) ? found.dataset.dropDay ?? null : null;
      const day = text ? parseDay(text) : null;
      return day && latest.current.canDrop(id, day) ? text : null;
    };
    const scroll = () => {
      frame = 0;
      if (!drag || !scroller) return;
      const by = drag.y < EDGE ? -SCROLL_STEP : drag.y > window.innerHeight - EDGE ? SCROLL_STEP : 0;
      if (by === 0) return;
      scroller.scrollTop += by;
      show({ ...drag, over: dayUnder(drag.id, drag.x, drag.y) });
      frame = requestAnimationFrame(scroll);
    };
    const at = (id: string, x: number, y: number) => {
      show({ id, x, y, over: dayUnder(id, x, y) });
      if (!frame) frame = requestAnimationFrame(scroll);
    };
    const begin = () => {
      if (!start) return;
      scroller = scrollerOf(el);
      window.getSelection()?.removeAllRanges();
      at(start.id, start.x, start.y);
    };
    const stop = () => {
      clearTimeout(start?.timer);
      cancelAnimationFrame(frame);
      frame = 0;
      start = null;
      if (drag) show(null);
    };

    const down = (e: PointerEvent) => {
      escaped = null;
      if (start) {
        // A second finger: a pinch or a scroll, not a drag.
        stop();
        return;
      }
      const id = e.button === 0 && e.isPrimary !== false ? (e.target as Element).closest?.<HTMLElement>("[data-session]")?.dataset.session : undefined;
      if (!id || !latest.current.canMove(id)) return;
      const touch = e.pointerType === "touch";
      start = { id, pointer: e.pointerId, x: e.clientX, y: e.clientY, touch };
      if (touch) start.timer = setTimeout(begin, HOLD_MS);
    };
    const move = (e: PointerEvent) => {
      if (!start || e.pointerId !== start.pointer) return;
      if (drag) {
        at(start.id, e.clientX, e.clientY);
        return;
      }
      const moved = Math.hypot(e.clientX - start.x, e.clientY - start.y);
      if (start.touch) {
        if (moved > FINGER_SLOP) stop();
      } else if (moved > MOUSE_SLOP) {
        begin();
        at(start.id, e.clientX, e.clientY);
      }
    };
    /** The click that follows letting go isn't a click on the session. */
    const noClick = (touch: boolean) => {
      const swallow = (c: Event) => {
        c.preventDefault();
        c.stopPropagation();
      };
      window.addEventListener("click", swallow, { capture: true, once: true });
      const letGo = () => {
        window.removeEventListener("click", swallow, { capture: true });
        window.removeEventListener("pointerdown", letGo, { capture: true });
      };
      // A new press is a new click.
      window.addEventListener("pointerdown", letGo, { capture: true });
      setTimeout(letGo, touch ? LATE_CLICK_MS : 0);
    };
    const up = (e: PointerEvent) => {
      if (escaped?.pointer === e.pointerId) {
        noClick(escaped.touch);
        escaped = null;
        return;
      }
      if (!start || e.pointerId !== start.pointer) return;
      const done = drag;
      const { touch } = start;
      stop();
      if (!done) return;
      noClick(touch);
      const day = done.over ? parseDay(done.over) : null;
      if (day) latest.current.onDrop(done.id, day);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || !drag) return;
      e.preventDefault();
      if (start) escaped = { pointer: start.pointer, touch: start.touch };
      stop();
    };
    // While a held session is dragged, the finger moves it and not the page, and the browser's own long-press menu stays shut.
    const hold = (e: Event) => {
      if (drag && e.cancelable) e.preventDefault();
    };
    const menu = (e: Event) => {
      if (start?.touch) e.preventDefault();
    };
    const native = (e: Event) => e.preventDefault();

    el.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", stop);
    window.addEventListener("blur", stop);
    window.addEventListener("keydown", key);
    el.addEventListener("touchmove", hold, { passive: false });
    el.addEventListener("contextmenu", menu);
    el.addEventListener("dragstart", native);
    return () => {
      stop();
      el.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", stop);
      window.removeEventListener("blur", stop);
      window.removeEventListener("keydown", key);
      el.removeEventListener("touchmove", hold);
      el.removeEventListener("contextmenu", menu);
      el.removeEventListener("dragstart", native);
    };
  }, [el, options.enabled]);

  return dragging;
}
