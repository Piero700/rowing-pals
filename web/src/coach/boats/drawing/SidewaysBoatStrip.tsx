// Port of DesignSystem/SidewaysBoatStrip.swift: a boat on its side and scrolling sideways (decision 82): the
// race-graphic boat to scale on open water in a panel with rounded corners. A boat longer than the strip (an eight)
// opens centred on `centreOn` (the viewer's seat, or the seat being chosen for) and shows a thin bar for where you
// are along it; a boat that fits sits in the middle of the water (children as a function get the strip's width to
// give `RaceBoat` as its `minWidth`). It scrolls with the wheel, a trackpad, touch or the arrow keys.

import { useCallback, useLayoutEffect, useRef, useState } from "react";
import type { ReactElement, ReactNode } from "react";

interface Scroll {
  offset: number;
  content: number;
  container: number;
}

export interface SidewaysBoatStripProps {
  /** The boat, or a function of the strip's width (0 until measured) so the water can fill it. */
  children: ReactNode | ((containerWidth: number) => ReactNode);
  /** Where along the drawing to open it centred, in the drawing's own coordinates (px). */
  centreOn?: number | null;
}

/** Where to scroll so `x` is in the middle, as near as the ends allow. */
export function scrollTargetFor(x: number, container: number, content: number): number {
  return Math.min(Math.max(x - container / 2, 0), Math.max(content - container, 0));
}

export function SidewaysBoatStrip({ children, centreOn = null }: SidewaysBoatStripProps): ReactElement {
  const scroller = useRef<HTMLDivElement>(null);
  const centred = useRef(false);
  const [scroll, setScroll] = useState<Scroll>({ offset: 0, content: 0, container: 0 });

  // Compared against the last size measured, not inside a state updater: React replays updaters from an older state
  // while the watcher's update waits, so "same as before?" there was never true and the strip redrew itself forever
  // (React #185). Nothing changed, nothing is queued.
  const measured = useRef<Scroll>(scroll);
  const measure = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    const next = { offset: el.scrollLeft, content: el.scrollWidth, container: el.clientWidth };
    const last = measured.current;
    if (last.offset === next.offset && last.content === next.content && last.container === next.container) return;
    measured.current = next;
    setScroll(next);
  }, []);

  // Watches the scroller and the boat in it, so a boat that changes size (a new type) updates what overflows.
  const observer = useRef<ResizeObserver | null>(null);
  useLayoutEffect(() => {
    if (typeof ResizeObserver === "undefined") return undefined;
    const watcher = new ResizeObserver(measure);
    observer.current = watcher;
    return () => {
      watcher.disconnect();
      observer.current = null;
    };
  }, [measure]);
  // After every render: the content may have changed size.
  useLayoutEffect(() => {
    measure();
    const el = scroller.current;
    const watcher = observer.current;
    if (!el || !watcher) return;
    watcher.disconnect();
    watcher.observe(el);
    for (const child of Array.from(el.children)) watcher.observe(child);
  });

  // Opens once with the seat in the middle, when the boat overflows.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (centred.current || !el || scroll.container <= 0 || scroll.content <= scroll.container / 2) return;
    centred.current = true;
    if (centreOn !== null && scroll.content > scroll.container + 1) {
      el.scrollLeft = scrollTargetFor(centreOn, scroll.container, scroll.content);
    }
  }, [scroll, centreOn]);

  const overflows = scroll.content > scroll.container + 1;
  const scrollable = Math.max(scroll.content - scroll.container, 0);
  const thumbShare = scroll.container / Math.max(scroll.content, 1);
  const thumbLeft = scrollable > 0 ? (scroll.offset / scrollable) * (1 - thumbShare) : 0;

  return (
    <div className="rb-strip">
      <div
        ref={scroller}
        className="rb-strip-scroll"
        onScroll={measure}
        // Focusable only when there is something to scroll to, so the arrow keys move the boat.
        tabIndex={overflows ? 0 : undefined}
        role={overflows ? "group" : undefined}
        aria-label={overflows ? "Boat, scrolls sideways" : undefined}
      >
        {typeof children === "function" ? children(scroll.container) : children}
      </div>
      {overflows ? (
        <div className="rb-strip-bar" aria-hidden="true">
          <div className="rb-strip-thumb" style={{ width: `${thumbShare * 100}%`, left: `${thumbLeft * 100}%` }} />
        </div>
      ) : null}
    </div>
  );
}
