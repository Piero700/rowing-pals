// The Coach and Squad filters of This week and Rowers (decision 125, spec section 9). Pure:
// the pages read the filter from the address, work out which squads are in view, and filter their own lists with it.

/** `coach` is "all", "me" or a coach's id; `squad` is "all" or a squad's id. */
export type CoachFilter = { coach: "all" | "me" | string; squad: "all" | string };

/** The squads in view: null for everything. A chosen squad narrows to that squad; "Me" or a named coach narrows to the
 * squads that coach looks after, and a coach with none linked shows everything (never an empty page). */
export function squadsInView(f: CoachFilter, squadCoaches: Map<string, string[]>, myId: string): Set<string> | null {
  if (f.squad !== "all") return new Set([f.squad]);
  if (f.coach === "all") return null;
  const who = f.coach === "me" ? myId : f.coach;
  const squads = [...squadCoaches].filter(([, coaches]) => coaches.includes(who)).map(([squadId]) => squadId);
  return squads.length === 0 ? null : new Set(squads);
}

/** True when a coach is picked but no squad has any coach yet: the filter can't narrow anything, so say how to set it up. */
export const needsPrompt = (f: CoachFilter, squadCoaches: Map<string, string[]>): boolean => f.coach !== "all" && squadCoaches.size === 0;

const touches = (ids: readonly string[], view: Set<string>) => ids.some((id) => view.has(id));

/** Rowers in a viewed squad. */
export const filterRowers = <T extends { squadIds: readonly string[] }>(rows: T[], view: Set<string> | null): T[] =>
  view === null ? rows : rows.filter((r) => touches(r.squadIds, view));

/** Practices for a viewed squad; a practice for the whole club (no squads) is always kept. */
export const filterPractices = <T extends { squadIds: readonly string[] }>(practices: T[], view: Set<string> | null): T[] =>
  view === null ? practices : practices.filter((p) => p.squadIds.length === 0 || touches(p.squadIds, view));

/** This week's lines: a rower's line goes by the rower's squads, a register by the session's; a boat line is always kept. */
export const filterLines = <T extends { rowerId?: string; squadIds?: readonly string[] }>(lines: T[], view: Set<string> | null, squadsOf: (rowerId: string) => readonly string[]): T[] =>
  view === null ? lines : lines.filter((l) =>
    l.rowerId !== undefined ? touches(squadsOf(l.rowerId), view) : !l.squadIds || l.squadIds.length === 0 || touches(l.squadIds, view));

/** The filter in an address: `?coach=me&squad=<id>`; a missing param is "all". */
export const paramsToFilter = (params: URLSearchParams): CoachFilter => ({ coach: params.get("coach") || "all", squad: params.get("squad") || "all" });

/** A copy of `params` with the filter written in (defaults leave the param out) and every other param kept. */
export function filterToParams(params: URLSearchParams, f: CoachFilter): URLSearchParams {
  const next = new URLSearchParams(params);
  for (const [name, value] of [["coach", f.coach], ["squad", f.squad]] as const) {
    if (value === "all") next.delete(name);
    else next.set(name, value);
  }
  return next;
}

/** The filter as it applies once the lists are known: a coach or squad that is gone from the address reads as "all", and
 * your own id reads as "me". */
export function resolveFilter(f: CoachFilter, coachIds: readonly string[], squadIds: readonly string[], loaded: boolean, myId = ""): CoachFilter {
  if (!loaded) return f;
  return {
    coach: myId !== "" && f.coach === myId ? "me" : f.coach === "all" || f.coach === "me" || coachIds.includes(f.coach) ? f.coach : "all",
    squad: f.squad === "all" || squadIds.includes(f.squad) ? f.squad : "all",
  };
}

/** `path` with the Coach and Squad filter (and the Rowers page's category) of the current address's `search` carried
 * over, so a link inside a page keeps the picked filter. Other params of `search` (`session`, `day`) are not copied. */
export function withFilterQuery(path: string, search: string): string {
  const current = new URLSearchParams(search);
  const [bare, own = ""] = path.split("?");
  const next = filterToParams(new URLSearchParams(own), paramsToFilter(current));
  const group = current.get("group");
  if (group && !next.has("group")) next.set("group", group);
  const text = next.toString();
  return text === "" ? bare : `${bare}?${text}`;
}

/** Params that only change what is shown beside a form: which view, which week, and the filter. */
export const WEEK_PARAMS = ["view", "week", "coach", "squad", "group"] as const;

/** `withFilterQuery`, keeping Month open too: for links between the week, its forms and back (decision 136). */
export function withWeekQuery(path: string, search: string): string {
  const full = withFilterQuery(path, search);
  if (new URLSearchParams(search).get("view") !== "month" || /[?&]view=/.test(full)) return full;
  return `${full}${full.includes("?") ? "&" : "?"}view=month`;
}
