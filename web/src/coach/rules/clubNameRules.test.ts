import { isSameName, key, maxLength, problem, takenMessage, tidied } from "./clubNameRules";

test("namesAreTidiedAsTheDatabaseStoresThem", () => {
  expect(tidied("  Tyne   Rowing  Club ")).toBe("Tyne Rowing Club");
  expect(tidied("UEA\tBoat\nClub")).toBe("UEA Boat Club");
});

test("capitalsAndSpacesDontMakeANewName", () => {
  expect(isSameName("Tyne RC", "tyne rc")).toBe(true);
  expect(isSameName("Tyne RC", "  TYNE   RC ")).toBe(true);
  expect(key("Tyne  RC")).toBe("tyne rc");
  expect(isSameName("Tyne RC", "Tyne ARC")).toBe(false);
  expect(isSameName("Tyne RC", "TyneRC")).toBe(false);
});

test("aNameNeedsSomethingAndFitsSixtyCharacters", () => {
  expect(problem("")).toBe("Give your club a name.");
  expect(problem("    ")).toBe("Give your club a name.");
  expect(problem("Tyne RC")).toBeNull();
  expect(problem("a".repeat(maxLength))).toBeNull();
  expect(problem("a".repeat(61))).toBe("Club names can be up to 60 characters.");
  // Extra spaces don't count towards the limit: they're taken out before saving.
  expect(problem("  " + "a".repeat(60) + "  ")).toBeNull();
});

test("theTakenMessageNamesTheClub", () => {
  expect(takenMessage(" tyne  rc ").startsWith("There’s already a club called tyne rc.")).toBe(true);
});
