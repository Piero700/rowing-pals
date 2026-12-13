import { useCallback, useEffect, useState } from "react";

/** Chart units per screen pixel for an SVG drawn `viewWidth` units wide and scaled to its box (1 until it has been
 *  measured, or where there is no ResizeObserver). Multiply a size in px by it to keep that size on screen. `ref` is a
 *  callback ref, so the measuring follows the svg whenever it mounts, unmounts or is replaced (a chart that first shows
 *  "Working out predictions…" draws its svg later). */
export function useSvgScale(viewWidth: number) {
  const [svg, setSvg] = useState<SVGSVGElement | null>(null);
  const [scale, setScale] = useState(1);
  const ref = useCallback((el: SVGSVGElement | null) => setSvg(el), []);
  useEffect(() => {
    if (!svg || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const width = svg.getBoundingClientRect().width;
      if (width > 0) setScale(viewWidth / width);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(svg);
    return () => observer.disconnect();
  }, [svg, viewWidth]);
  return { ref, scale };
}
