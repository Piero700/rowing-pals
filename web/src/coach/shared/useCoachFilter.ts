import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { filterToParams, paramsToFilter, type CoachFilter } from "./coachFilter";

/** The Coach and Squad filter, kept in the address (`?coach=me&squad=<id>`). A change is a push, so the browser's back
 * undoes it, and every other param (`?session`, `?version`) stays. */
export function useCoachFilter(): [CoachFilter, (f: CoachFilter) => void] {
  const [params, setParams] = useSearchParams();
  const coach = params.get("coach");
  const squad = params.get("squad");
  const filter = useMemo(() => paramsToFilter(new URLSearchParams({ ...(coach ? { coach } : {}), ...(squad ? { squad } : {}) })), [coach, squad]);
  const change = useCallback((f: CoachFilter) => setParams((current) => filterToParams(current, f)), [setParams]);
  return [filter, change];
}
