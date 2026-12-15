import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { readColours, storeColours } from "./coloursStore";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => vi.restoreAllMocks());

it("startsOnPaletteA", () => expect(readColours("")).toBe("a"));
it("aQueryParamWinsAndIsKeptForTheTab", () => {
  expect(readColours("?colours=b")).toBe("b");
  expect(readColours("")).toBe("b");
});
it("anUnknownParamFallsBackToTheStoredValueThenA", () => {
  expect(readColours("?colours=x")).toBe("a");
  storeColours("b");
  expect(readColours("?colours=x")).toBe("b");
});
it("storingAChoiceSetsTheLocalKeyAndClearsTheTabKey", () => {
  readColours("?colours=b");
  expect(sessionStorage.getItem("rp.coach.colours.tab")).toBe("b");
  storeColours("a");
  expect(localStorage.getItem("rp.coach.colours")).toBe("a");
  expect(sessionStorage.getItem("rp.coach.colours.tab")).toBeNull();
  expect(readColours("")).toBe("a");
});
it("survivesStorageThatThrows", () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  expect(readColours("")).toBe("a");
  expect(readColours("?colours=b")).toBe("b");
  expect(() => storeColours("b")).not.toThrow();
});
