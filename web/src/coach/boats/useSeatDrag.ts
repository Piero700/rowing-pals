// Drag a seated rower onto another seat to swap them (decision 88, CrewBoatView's draggable seats), with pointer events
// so a mouse, a finger and a pen all work. A press starts a drag only after `BOAT.dragHoldMs` without moving, so a tap
// never drags and a swipe along the boat still scrolls it. Keyboard users crew by tap then tap, which needs no drag.
import { useCallback, useEffect, useRef, useState } from "react";
import { BOAT } from "../tokens";
import type { SeatButtonProps } from "./drawing/RaceBoat";

export interface SeatDrag {
  /** The seat being dragged. */
  seat: number;
  /** Where the pointer is (viewport px). */
  x: number;
  y: number;
  /** The seat under the pointer, if any. */
  over: number | null;
}

export interface UseSeatDragOptions {
  /** Only a seat with a rower in it can be picked up. */
  canDrag: (seat: number) => boolean;
  /** Dropped on another seat: the two swap whoever is in them. */
  onSwap: (from: number, to: number) => void;
  /** Which seat is at a point of the screen; the seat buttons by default. */
  seatAt?: (x: number, y: number) => number | null;
}

/** The seat whose button (marked `data-seat`) is under this point. */
export function seatAtPoint(x: number, y: number): number | null {
  const found = document.elementFromPoint?.(x, y)?.closest("[data-seat]");
  const seat = found ? Number(found.getAttribute("data-seat")) : Number.NaN;
  return Number.isInteger(seat) ? seat : null;
}

interface Press {
  pointerId: number;
  seat: number;
  x: number;
  y: number;
  active: boolean;
  timer: ReturnType<typeof setTimeout> | null;
}

export function useSeatDrag(options: UseSeatDragOptions) {
  const latest = useRef(options);
  latest.current = options;
  const [drag, setDrag] = useState<SeatDrag | null>(null);
  const press = useRef<Press | null>(null);
  const cleanup = useRef<(() => void) | null>(null);
  // The click that follows the end of a drag is not a tap on a seat.
  const justDragged = useRef(false);
  const clearTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const finish = useCallback(() => {
    const current = press.current;
    if (current?.timer) clearTimeout(current.timer);
    if (current?.active) {
      if (clearTimer.current) clearTimeout(clearTimer.current);
      clearTimer.current = setTimeout(() => { justDragged.current = false; clearTimer.current = null; }, BOAT.dragHoldMs);
    }
    press.current = null;
    cleanup.current?.();
    cleanup.current = null;
    setDrag(null);
  }, []);

  useEffect(() => () => {
    finish();
    if (clearTimer.current) clearTimeout(clearTimer.current);
  }, [finish]);

  const start = useCallback((seat: number, event: { pointerId: number; clientX: number; clientY: number }) => {
    finish();
    justDragged.current = false;
    const current: Press = { pointerId: event.pointerId, seat, x: event.clientX, y: event.clientY, active: false, timer: null };
    press.current = current;
    const at = (x: number, y: number) => (latest.current.seatAt ?? seatAtPoint)(x, y);

    current.timer = setTimeout(() => {
      current.timer = null;
      current.active = true;
      justDragged.current = true;
      setDrag({ seat, x: current.x, y: current.y, over: null });
    }, BOAT.dragHoldMs);

    const onMove = (e: PointerEvent) => {
      if (e.pointerId !== current.pointerId) return;
      if (!current.active) {
        // Moving before the hold ends is a scroll or a stray touch: no drag.
        if (Math.hypot(e.clientX - current.x, e.clientY - current.y) > BOAT.dragSlop) finish();
        return;
      }
      current.x = e.clientX;
      current.y = e.clientY;
      setDrag({ seat, x: e.clientX, y: e.clientY, over: at(e.clientX, e.clientY) });
    };
    const onUp = (e: PointerEvent) => {
      if (e.pointerId !== current.pointerId) return;
      const dropped = current.active ? at(e.clientX, e.clientY) : null;
      finish();
      if (dropped !== null && dropped !== seat) latest.current.onSwap(seat, dropped);
    };
    const onCancel = (e: PointerEvent) => {
      if (e.pointerId === current.pointerId) finish();
    };
    // Once dragging, the page must not scroll under the finger.
    const onTouchMove = (e: TouchEvent) => {
      if (current.active && e.cancelable) e.preventDefault();
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("touchmove", onTouchMove, { passive: false });
    cleanup.current = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("touchmove", onTouchMove);
    };
  }, [finish]);

  /** Props for a seat's button. */
  const bind = useCallback((seat: number): SeatButtonProps => ({
    "data-seat": String(seat),
    "data-drag": drag?.seat === seat ? "from" : drag?.over === seat ? "over" : undefined,
    onPointerDown: (e) => {
      // A mouse drags with its main button only.
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (!latest.current.canDrag(seat)) return;
      start(seat, e);
    },
    onClickCapture: (e) => {
      if (justDragged.current) {
        // Only the one click that ends the drag is swallowed.
        justDragged.current = false;
        e.preventDefault();
        e.stopPropagation();
      }
    },
    onContextMenu: (e) => {
      // A long press on a touch screen would open the browser's menu over the drag.
      if (press.current !== null) e.preventDefault();
    },
  }), [drag, start]);

  return { drag, bind };
}
