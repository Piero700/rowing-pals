import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { readVersion, storeVersion } from "./versionStore";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => vi.restoreAllMocks());

it("startsOnTheOldVersion", () => expect(readVersion("")).toBe("old"));
it("aQueryParamWinsAndIsKeptForTheTab", () => {
  storeVersion("old");
  expect(readVersion("?version=new")).toBe("new");
  expect(readVersion("")).toBe("new");
});
it("storingAChoiceClearsTheTabOverride", () => {
  readVersion("?version=new");
  storeVersion("old");
  expect(readVersion("")).toBe("old");
});
it("theStoredChoiceWinsWithNoParam", () => {
  storeVersion("new");
  expect(readVersion("")).toBe("new");
});
it("ignoresAnUnknownParam", () => expect(readVersion("?version=beta")).toBe("old"));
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
  expect(readVersion("")).toBe("old");
  expect(readVersion("?version=new")).toBe("new");
  expect(() => storeVersion("new")).not.toThrow();
});
