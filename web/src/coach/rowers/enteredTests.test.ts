import { expect, it } from "vitest";
import { mergeEntered, type EnteredTest } from "./enteredTests";

const row = (id: string, timeMs: number, setOn: string, createdAt = `${setOn}T10:00:00Z`): EnteredTest =>
  ({ id, userId: "a", key: "2k", distanceM: 2000, timeMs, setOn, createdAt, workoutId: null });

it("a current time already in the history isn't listed twice", () => {
  const all = mergeEntered([row("h1", 400_000, "2026-01-01"), row("h2", 395_000, "2026-06-01")], [row("d1", 395_000, "2026-06-01")]);
  expect(all.map((r) => r.id)).toEqual(["h1", "h2"]);
});
it("one that isn't is added, oldest day first, then as typed", () => {
  const all = mergeEntered([row("h1", 400_000, "2026-06-01", "2026-06-01T12:00:00Z"), row("h2", 401_000, "2026-06-01", "2026-06-01T09:00:00Z")], [row("d1", 395_000, "2026-01-01")]);
  expect(all.map((r) => r.id)).toEqual(["d1", "h2", "h1"]);
});
