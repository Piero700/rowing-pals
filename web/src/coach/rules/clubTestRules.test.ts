import { describe, expect, it } from "vitest";
import { label, problem } from "./clubTestRules";

describe("ClubTestRules", () => {
  it("aTestIsNamedFromItsDistanceOrTime", () => {
    expect(label(750, null)).toBe("750m");
    expect(label(3000, null)).toBe("3k");
    expect(label(null, 30)).toBe("30s");
    expect(label(null, 1200)).toBe("20min");
    // 120 seconds and 2 minutes are the same test.
    expect(label(null, 120)).toBe("2min");
    expect(label(null, null)).toBeNull();
  });

  it("limitsMatchTheDatabase", () => {
    expect(problem(99, null, [])).toBe("A distance test must be between 100m and 100,000m.");
    expect(problem(100_001, null, [])).toBe("A distance test must be between 100m and 100,000m.");
    expect(problem(100, null, [])).toBeNull();
    expect(problem(null, 9, [])).toBe("A timed test must be from 10 seconds to 120 minutes.");
    expect(problem(null, 7201, [])).toBe("A timed test must be from 10 seconds to 120 minutes.");
    expect(problem(null, 10, [])).toBeNull();
    expect(problem(null, null, [])).toBe("Enter a distance or a time.");
  });

  it("standardTestsAndDuplicatesAreRefused", () => {
    expect(problem(2000, null, [])).toBe("That's already a standard test.");
    expect(problem(null, 1800, [])).toBe("That's already a standard test.");
    expect(problem(750, null, [{ label: "750M" }])).toBe("Your club already has a 750m test.");
    expect(problem(750, null, [{ label: "3k" }])).toBeNull();
  });
});
