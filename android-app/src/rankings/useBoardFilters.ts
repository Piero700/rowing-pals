import { useEffect, useState } from "react";
import { currentViewer, type Viewer } from "@/lib/viewer";
import { ownFilters, type Filters } from "./filters";

/** A board's filters: the viewer's own group until they choose. Null until the app knows who they are. */
export function useBoardFilters() {
  const [viewer, setViewer] = useState<Viewer | null>(null);
  const [filters, setFilters] = useState<Filters | null>(null);
  useEffect(() => {
    let here = true;
    currentViewer().then((found) => {
      if (!here) return;
      setViewer(found);
      setFilters((held) => held ?? ownFilters(found));
    }, () => here && setFilters((held) => held ?? { gender: null, level: null, scope: "club" }));
    return () => {
      here = false;
    };
  }, []);
  return { viewer, filters, setFilters };
}
