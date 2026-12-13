// Port of Core/Models/RowerGroup.swift: the four groups a coach plans by on Who's available (decision 123).
import type { ClubMember, RowerCategory, RowerGender } from "./calendarTypes";

export type RowerGroup = "seniorMen" | "seniorWomen" | "noviceMen" | "noviceWomen" | "notSet";

/** In the order they're shown; rowers with no gender go last, in Not set. */
export const ROWER_GROUPS: readonly RowerGroup[] = ["seniorMen", "seniorWomen", "noviceMen", "noviceWomen", "notSet"];

export const GROUP_NAMES: Record<RowerGroup, string> = {
  seniorMen: "Senior men",
  seniorWomen: "Senior women",
  noviceMen: "Novice men",
  noviceWomen: "Novice women",
  notSet: "Not set",
};

/** No gender is Not set; no category counts as novice, the column's default. */
export function rowerGroupOf(p: { gender: string | null; category: string | null }): RowerGroup {
  if (p.gender !== "M" && p.gender !== "F") return "notSet";
  const senior = p.category === "senior";
  if (p.gender === "M") return senior ? "seniorMen" : "noviceMen";
  return senior ? "seniorWomen" : "noviceWomen";
}

const asGender = (v: unknown): RowerGender | null => (v === "M" || v === "F" ? v : null);
const asCategory = (v: unknown): RowerCategory | null => (v === "novice" || v === "senior" ? v : null);
const asSide = (v: unknown) => (v === "stroke" || v === "bow" || v === "both" || v === "cox" ? v : null);

/** ClubMember's decoder: side, gender and category may be absent or unrecognised (older database). */
export function decodeClubMember(json: Record<string, unknown>): ClubMember {
  // Swift's decode throws when either is missing or isn't a string.
  if (typeof json.id !== "string") throw new Error("A member has no id.");
  if (typeof json.display_name !== "string") throw new Error("A member has no display name.");
  return {
    id: json.id,
    displayName: json.display_name,
    side: asSide(json.side),
    gender: asGender(json.gender),
    category: asCategory(json.category),
  };
}
