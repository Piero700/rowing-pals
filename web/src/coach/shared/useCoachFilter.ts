import { useCallback, useMemo } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { filterToParams, paramsToFilter, withFilterQuery, type CoachFilter } from "./coachFilter";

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

/** Turns a path into one that keeps this address's Coach and Squad filter, for links that stay inside a filtered page. */
export function useFilterPath(): (path: string) => string {
  const { search } = useLocation();
  return useCallback((path: string) => withFilterQuery(path, search), [search]);
}
