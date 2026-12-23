import { expect, test, vi } from "vitest";
vi.mock("@react-native-async-storage/async-storage", () => ({ default: { getItem: async () => null, setItem: async () => undefined } }));
vi.mock("react-native", () => ({ AppState: { addEventListener: () => undefined }, Platform: { OS: "android" } }));
import { reachesBack } from "@/lib/streak";
import { STANDARD_TESTS } from "@/log/tests";
import { filtersText } from "./filters";
import { bestEach, gapText, groupBest } from "./testBoards";
import { periodStart } from "./volume";

const twoK = STANDARD_TESTS.find((one) => one.key === "2k")!;
const half = STANDARD_TESTS.find((one) => one.key === "30min")!;
const result = (user_id: string, time_ms: number, distance_m = 2000) => ({ user_id, time_ms, distance_m, distance_key: "2k", profiles: { display_name: user_id } });

test("weeks start on Monday, months and years on the 1st", () => {
  const sunday = new Date(2026, 11, 27);
  expect([periodStart("week", sunday), periodStart("month", sunday), periodStart("year", sunday)]).toEqual(["2026-12-21", "2026-12-01", "2026-01-01"]);
  expect(periodStart("week", new Date(2026, 11, 21))).toBe("2026-12-21");
});
test("one best each: fastest for a distance, furthest for a time", () => {
  expect(bestEach(twoK, [result("a", 430_000), result("b", 425_000), result("a", 420_000)]).map((r) => [r.user_id, r.time_ms])).toEqual([["a", 420_000], ["b", 425_000]]);
  expect(bestEach(half, [result("a", 1_800_000, 8000), result("b", 1_800_000, 8100)])[0].user_id).toBe("b");
});
test("best in your group says how you stand, and a tie is yours", () => {
  expect(groupBest(twoK, [], "me").standing).toBe("No results in your group yet");
  expect(groupBest(twoK, [result("a", 420_000)], "me").standing).toBe("No result from you yet");
  expect(groupBest(twoK, [result("a", 420_000), result("me", 426_500)], "me").standing).toBe("You’re 6.5s behind");
  expect(groupBest(twoK, [result("a", 420_000), result("me", 420_000)], "me")).toMatchObject({ isYou: true, standing: "Fastest in your group" });
  expect(gapText(64_200)).toBe("1:04.2");
});
test("filters read as a group and who it is among", () => {
  expect(filtersText({ gender: "M", level: "senior", scope: "club" })).toBe("Senior men · My club");
  expect(filtersText({ gender: null, level: null, scope: "following" })).toBe("All rowers · Following");
});
test("only an unbroken streak asks for older days", () => {
  const today = new Date(2026, 11, 23);
  expect(reachesBack(new Set(["2026-12-22", "2026-12-21", "2026-12-20", "2026-12-19", "2026-12-18"]), "2026-12-18", today)).toBe(true);
  expect(reachesBack(new Set(["2026-12-22"]), "2026-12-01", today)).toBe(false);
});
