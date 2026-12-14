import { describe, expect, it } from "vitest";
import { countText, kmText, missingText, partsText, periodText } from "./display";

describe("display helpers", () => {
  it("countText picks the singular for one and the plural otherwise", () => {
    expect(countText(1, "session")).toBe("1 session");
    expect(countText(0, "session")).toBe("0 sessions");
    expect(countText(2, "boat", "boats")).toBe("2 boats");
  });

  it("kmText shows one decimal and drops a trailing .0", () => {
    expect(kmText(42_500)).toBe("42.5 km");
    expect(kmText(0)).toBe("0 km");
    expect(kmText(60_000)).toBe("60 km");
  });

  it("partsText gives the rounded share, the counts and the start date", () => {
    expect(partsText(9, 11, new Date(2026, 11, 1))).toBe("82% · 9 of 11 since 1 Dec");
    expect(partsText(0, 5)).toBe("0% · 0 of 5");
  });

  it("partsText says no sessions yet rather than a percentage when nothing is counted", () => {
    expect(partsText(0, 0)).toBe("No sessions yet");
  });

  it("missingText explains why a value is absent", () => {
    expect(missingText("none", "erg posts")).toBe("No erg posts yet");
    expect(missingText("none")).toBe("Nothing yet");
    expect(missingText("notRecorded")).toBe("Not recorded");
    expect(missingText("na")).toBe("—");
    expect(missingText("notLoaded")).toBe("Not loaded");
  });

  it("periodText uses a day range within one month and full dates across months", () => {
    expect(periodText(new Date(2026, 10, 1), new Date(2026, 11, 14))).toBe("1 Nov–14 Dec");
    expect(periodText(new Date(2026, 11, 3), new Date(2026, 11, 10))).toBe("3–10 Dec");
  });
});
