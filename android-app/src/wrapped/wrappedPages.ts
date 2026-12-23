import type { Season } from "./wrappedService";

export const PAGES = ["season", "totals", "streaks", "pbs", "crew", "mix"] as const;
export type WrappedPage = (typeof PAGES)[number];
export const PAGE_NAMES: Record<WrappedPage, string> = { season: "Your season", totals: "Totals", streaks: "Streaks", pbs: "Personal bests", crew: "Club and crew", mix: "Training mix" };

export const isEmpty = (season: Season): boolean => season.sessions === 0 && season.metres === 0;
/** A season with nothing in it is one page that says so. */
export const pagesFor = (season: Season): readonly WrappedPage[] => (isEmpty(season) ? ["season"] : PAGES);

export const hoursOf = (ms: number): string => (ms / 3_600_000).toFixed(1);
export const secondsOf = (ms: number): string => `${(ms / 1000).toFixed(1)}s`;
