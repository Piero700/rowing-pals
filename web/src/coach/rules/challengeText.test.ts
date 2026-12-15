import { describe, expect, it } from "vitest";
import type { Challenge } from "./challengeRules";
import { days, kilometres, metres, ordinal, subtitle, when } from "./challengeText";
import { at } from "./testFixtures";

const challenge = (startsOn: string, endsOn: string): Challenge => ({
  id: "c-1", clubId: "club-1", kind: "target", title: "Test", targetM: 100_000, squadIds: [], startsOn, endsOn,
});

describe("ChallengeText", () => {
  it("daysReadAsARange", () => {
    expect(days(challenge("2026-11-01", "2026-11-30"))).toBe("1 – 30 Nov");
    expect(days(challenge("2026-10-28", "2026-11-03"))).toBe("28 Oct – 3 Nov");
    expect(days(challenge("2026-11-01", "2026-11-01"))).toBe("Sun 1 Nov");
  });

  it("whenSaysWhereItStands", () => {
    const november = challenge("2026-11-01", "2026-11-30");
    expect(when(november, at(2026, 10, 20, 9))).toBe("Starts Sun 1 Nov");
    expect(when(november, at(2026, 11, 28, 9))).toBe("3 days left");
    expect(when(november, at(2026, 11, 30, 9))).toBe("Last day");
    expect(when(november, at(2026, 12, 2, 9))).toBe("Finished 30 Nov");
  });

  it("metresAreGroupedAndKilometresHaveOneDecimal", () => {
    expect(metres(42_000)).toBe("42,000 m");
    expect(kilometres(100_000)).toBe("100 km");
    expect(ordinal(1)).toBe("1st");
    expect(ordinal(2)).toBe("2nd");
    expect(ordinal(3)).toBe("3rd");
    expect(ordinal(11)).toBe("11th");
    expect(ordinal(22)).toBe("22nd");
  });

  it("theSubtitleNamesTheGoalByKind", () => {
    expect(subtitle(challenge("2026-11-01", "2026-11-30"))).toBe("1 – 30 Nov · 100,000 m each");
    expect(subtitle({ ...challenge("2026-11-01", "2026-11-30"), kind: "club_total", targetM: 2_000_000 })).toBe("1 – 30 Nov · 2,000,000 m together");
    expect(subtitle({ ...challenge("2026-11-01", "2026-11-30"), kind: "squads", targetM: null, squadIds: ["a", "b", "c"] })).toBe("1 – 30 Nov · 3 squads");
  });
});
