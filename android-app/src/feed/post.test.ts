import { expect, test } from "vitest";
import { leadOf, photosOf, type Piece } from "./post";
import { repsOf } from "./reps";
import { countReactions, withReaction } from "./reactions";

const piece = (values: Partial<Piece>): Piece => ({
  id: "a", label: "main", position: 0, distance_m: 2000, time_ms: 420_000, split_ms: 105_000, monitor_photo_path: null, screen_photo_paths: null, is_lead: false, was_edited: false,
  is_interval: false, rep_times_ms: null, rep_distances_m: null, rep_rates: null, ...values,
});

test("the main piece leads unless another was chosen, and its photos come first, each once", () => {
  const warmup = piece({ id: "w", label: "warmup", monitor_photo_path: "w.jpg" });
  const main = piece({ id: "m", position: 1, monitor_photo_path: "m.jpg", screen_photo_paths: ["m2.jpg", "m.jpg"] });
  expect(leadOf({ segments: [warmup, main] })?.id).toBe("m");
  expect(leadOf({ segments: [{ ...warmup, is_lead: true }, main] })?.id).toBe("w");
  expect(photosOf({ segments: [warmup, main], session_photos: [{ position: 1, path: "b" }, { position: 0, path: "a" }] })).toEqual(["m.jpg", "m2.jpg", "w.jpg", "a", "b"]);
});

test("reps show only when they add up to the piece", () => {
  const four = { is_interval: true, distance_m: 2000, time_ms: 420_000, rep_times_ms: [105_000, 104_000, 106_000, 105_000], rep_distances_m: [500, 500, 500, 500], rep_rates: [28, 0, 30, 31] };
  expect(repsOf(piece(four)).map((rep) => rep.rate)).toEqual([28, null, 30, 31]);
  expect(repsOf(piece({ ...four, rep_times_ms: [105_000, 104_000], rep_distances_m: [500, 500] }))).toEqual([]);
  expect(repsOf(piece({ ...four, is_interval: false }))).toEqual([]);
});

test("a rep read twice from overlapping screens is counted once", () => {
  const twice = { is_interval: true, distance_m: 1500, time_ms: 1, rep_times_ms: [105_000, 104_000, 104_000, 106_000], rep_distances_m: [500, 500, 500, 500] };
  expect(repsOf(piece(twice)).map((rep) => rep.timeMs)).toEqual([105_000, 104_000, 106_000]);
});

test("reactions count people and know mine", () => {
  const rows = withReaction([{ kind: "clap", user_id: "x" }, { kind: "fire", user_id: "x" }], "clap", "me", true);
  expect(countReactions(rows, "me")).toEqual([{ kind: "fire", count: 1, mine: false }, { kind: "clap", count: 2, mine: true }]);
  expect(countReactions(withReaction(rows, "clap", "me", false), "me")[1]).toEqual({ kind: "clap", count: 1, mine: false });
});
