import { beforeEach, describe, expect, test } from "vitest";
import { at } from "../rules/testFixtures";
import { dismiss, dismissedKeys, dismissedToday, undo } from "./dismissals";

const monday = at(2026, 12, 14, 9);
beforeEach(() => localStorage.clear());

describe("dismissals", () => {
  test("aTickIsRememberedForTheLocalDay", () => {
    expect(dismissedToday("a", monday)).toBe(false);
    dismiss("a", monday);
    expect(dismissedToday("a", monday)).toBe(true);
    expect(dismissedToday("a", at(2026, 12, 14, 23, 59))).toBe(true);
  });

  test("dismissedComesBackTomorrow", () => {
    dismiss("a", monday);
    expect(dismissedToday("a", at(2026, 12, 15, 0, 1))).toBe(false);
    expect(dismissedKeys(at(2026, 12, 15, 0, 1))).toEqual([]);
  });

  test("clearingOnANewDayDropsYesterdaysKeys", () => {
    dismiss("a", monday);
    dismiss("b", at(2026, 12, 15, 9));
    expect(dismissedKeys(at(2026, 12, 15, 9))).toEqual(["b"]);
  });

  test("undoBringsALineBackAndKeepsTheOrder", () => {
    dismiss("a", monday);
    dismiss("b", monday);
    dismiss("a", monday);
    undo("a");
    expect(dismissedKeys(monday)).toEqual(["b"]);
    undo("never-cleared");
    expect(dismissedKeys(monday)).toEqual(["b"]);
  });

  test("unreadableStorageClearsNothing", () => {
    localStorage.setItem("rowingpals.coach.needsYouDone", "{not json");
    expect(dismissedKeys(monday)).toEqual([]);
    dismiss("a", monday);
    expect(dismissedToday("a", monday)).toBe(true);
  });
});
