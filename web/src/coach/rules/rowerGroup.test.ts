import { describe, expect, it } from "vitest";
import { decodeClubMember, GROUP_NAMES, ROWER_GROUPS, rowerGroupOf } from "./rowerGroup";

// Who's available groups rowers by gender and level (decision 123).
describe("rower group", () => {
  it("groupsFromGenderAndCategory", () => {
    expect(rowerGroupOf({ gender: "M", category: "senior" })).toBe("seniorMen");
    expect(rowerGroupOf({ gender: "F", category: "senior" })).toBe("seniorWomen");
    expect(rowerGroupOf({ gender: "M", category: "novice" })).toBe("noviceMen");
    expect(rowerGroupOf({ gender: "F", category: "novice" })).toBe("noviceWomen");
  });

  it("missingGenderIsNotSet", () => {
    expect(rowerGroupOf({ gender: null, category: "senior" })).toBe("notSet");
  });

  it("missingCategoryIsNovice", () => {
    expect(rowerGroupOf({ gender: "F", category: null })).toBe("noviceWomen");
  });

  it("orderAndLabels", () => {
    expect(ROWER_GROUPS.map((g) => GROUP_NAMES[g])).toEqual([
      "Senior men", "Senior women", "Novice men", "Novice women", "Not set",
    ]);
  });

  it("decodesWithoutGenderAndCategory", () => {
    const id = "6f1c0c1e-0000-4000-8000-000000000001";
    const bare = decodeClubMember({ id, display_name: "Kate" });
    expect(bare.gender).toBeNull();
    expect(rowerGroupOf(bare)).toBe("notSet");

    const full = decodeClubMember({ id, display_name: "Kate", gender: "F", category: "senior", side: "cox" });
    expect(rowerGroupOf(full)).toBe("seniorWomen");
    expect(full.side).toBe("cox");
  });

  it("decodeThrowsWithoutIdOrName", () => {
    expect(() => decodeClubMember({ display_name: "Kate" })).toThrow();
    expect(() => decodeClubMember({ id: "a", display_name: null })).toThrow();
    expect(() => decodeClubMember({ id: 5, display_name: "Kate" })).toThrow();
  });
});
