import type { Viewer } from "@/lib/viewer";

/* The iPhone's RankingsFilters, ViewerGroup and SocialScope. */
export type Level = "senior" | "novice";
export type RankScope = "club" | "following";
export type Filters = { gender: "M" | "F" | null; level: Level | null; scope: RankScope };

/** "Senior men", "Women", "All rowers". */
export function groupLabel({ gender, level }: Pick<Filters, "gender" | "level">): string {
  const noun = gender === "M" ? "men" : gender === "F" ? "women" : "rowers";
  if (level) return `${level === "senior" ? "Senior" : "Novice"} ${noun}`;
  return gender === "M" ? "Men" : gender === "F" ? "Women" : "All rowers";
}
export const filtersText = (filters: Filters) => `${groupLabel(filters)} · ${filters.scope === "club" ? "My club" : "Following"}`;

/** What a board opens on: the viewer's own group in their club, or everyone when they haven't given a gender. */
export function ownFilters(viewer: Viewer): Filters {
  const gender = viewer.gender === "M" || viewer.gender === "F" ? viewer.gender : null;
  return { gender, level: gender && (viewer.category === "senior" || viewer.category === "novice") ? viewer.category : null, scope: "club" };
}

/** Who can be on a board: coaches who don't row are left out. */
export const rankedIds = (viewer: Viewer, scope: RankScope): string[] =>
  (scope === "club" ? viewer.clubmateIds : viewer.followingIds).filter((id) => !viewer.nonRowerIds.has(id) && (id !== viewer.userId || viewer.isRower));
