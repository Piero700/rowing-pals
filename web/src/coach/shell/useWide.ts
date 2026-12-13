import { useEffect, useState } from "react";
import { WIDE_MIN_PX } from "../tokens";

const QUERY = `(min-width: ${WIDE_MIN_PX}px)`;

/** True while the window is at least WIDE_MIN_PX wide. */
export function useWide(): boolean {
  const [wide, setWide] = useState(() => window.matchMedia(QUERY).matches);
  useEffect(() => {
    const list = window.matchMedia(QUERY);
    const update = () => setWide(list.matches);
    update();
    list.addEventListener("change", update);
    return () => list.removeEventListener("change", update);
  }, []);
  return wide;
}
