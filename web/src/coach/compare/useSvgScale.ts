import { useEffect, useRef, useState } from "react";

/** Chart units per screen pixel for an SVG drawn `viewWidth` units wide and scaled to its box (1 until it has been
 *  measured, or where there is no ResizeObserver). Multiply a size in px by it to keep that size on screen. */
export function useSvgScale(viewWidth: number) {
  const ref = useRef<SVGSVGElement | null>(null);
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const svg = ref.current;
    if (!svg || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const width = svg.getBoundingClientRect().width;
      if (width > 0) setScale(viewWidth / width);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(svg);
    return () => observer.disconnect();
  }, [viewWidth]);
  return { ref, scale };
}
