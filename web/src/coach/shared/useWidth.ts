import { useCallback, useEffect, useState } from "react";

/** How wide an element is on screen, in px, following it as it changes; `fallback` until it has been measured. `ref` is
 *  a callback ref, so the measuring starts whenever the element appears. */
export function useWidth<T extends Element>(fallback: number): { ref: (el: T | null) => void; width: number } {
  const [el, setEl] = useState<T | null>(null);
  const [width, setWidth] = useState(fallback);
  const ref = useCallback((next: T | null) => setEl(next), []);
  useEffect(() => {
    if (!el || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const now = el.getBoundingClientRect().width;
      if (now > 0) setWidth(now);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [el]);
  return { ref, width };
}
