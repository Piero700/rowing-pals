import { describe, expect, it } from "vitest";
import { firstName, initials } from "./names";

describe("firstName", () => {
  it("isTheFirstWord", () => {
    expect(firstName("Ben Carter")).toBe("Ben");
    expect(firstName("Madonna")).toBe("Madonna");
  });
  it("ignoresLeadingAndRepeatedSpaces", () => {
    expect(firstName("  Nina  Bergström")).toBe("Nina");
    expect(firstName("Ann\tMarie Lee")).toBe("Ann");
  });
  it("isEmptyForNoName", () => {
    expect(firstName("")).toBe("");
    expect(firstName("   ")).toBe("");
  });
});

describe("initials", () => {
  it("isTheFirstLetterOfTheFirstTwoWordsInCapitals", () => {
    expect(initials("Ben Carter")).toBe("BC");
    expect(initials("ann marie lee")).toBe("AM");
    expect(initials("Madonna")).toBe("M");
  });
  it("ignoresExtraSpaceAndIsEmptyForNoName", () => {
    expect(initials("  Nina   Bergström ")).toBe("NB");
    expect(initials("")).toBe("");
  });
});
