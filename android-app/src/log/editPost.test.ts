import { describe, expect, it, vi } from "vitest";
vi.mock("expo-crypto", () => ({ randomUUID: () => crypto.randomUUID() }));
vi.mock("./photoFiles", () => ({ photoBytes: async () => new ArrayBuffer(1) }));
vi.mock("@/lib/supabase", () => ({ rowsOf: (answer: { data: unknown }) => answer.data }));
vi.mock("@/lib/viewer", () => ({}));
import { correction } from "@/post/splits";
import { numbersEdited, postedReps, postedSplits, withDistance, withRep } from "./draft";
import { editPayload, hasChanges, reviewOf, type StoredPost, type StoredSegment } from "./editPost";
import * as R from "./review";
import { STANDARD_TESTS } from "./tests";

const segment = (more: Partial<StoredSegment> = {}): StoredSegment => ({
  id: "a", label: "main", position: 0, distance_m: 2000, time_ms: 420_000, rate: 30, monitor_photo_path: "me/s/0.jpg", screen_photo_paths: null, ocr_confidence: 0.9, was_edited: false, rep_distance_m: null,
  splits_500_ms: [105_000, 105_000, 105_000, 105_000], is_interval: false, rep_times_ms: null, rep_distances_m: null, rep_rates: null, ...more,
});
const reps = segment({ is_interval: true, splits_500_ms: null, rep_distance_m: 500, rep_times_ms: [105_000, 105_000, 105_000, 105_000], rep_distances_m: [500, 500, 500, 500], rep_rates: [30, 0, 30, 30] });
const post = (segments: StoredSegment[], more: Partial<StoredPost> = {}): StoredPost => ({
  id: "s", user_id: "me", posted_by: null, caption: "Hard", visibility: "club", zone: "AN", rpe: 9, workout_label: "2k test", is_ranked: true, erg_event_id: null, photo_verified: true, segments, session_photos: [{ path: "me/s/g.jpg", position: 0 }], ...more,
});
const open = (stored: StoredPost) => ({ id: "s", eventId: stored.erg_event_id, people: [], review: reviewOf(stored, new Map(), [], []) });
const paths = new Map([["a", ["me/s/0.jpg"]]]);

describe("editing a post", () => {
  it("opens as it was posted, with nothing changed and nothing to answer", () => {
    const { review } = open(post([segment()]));
    expect([review.test?.key, review.zone, review.effort, review.visibility, R.blocker(review), R.suggestedTest(review), R.isManual(review), R.offersTurns(review)]).toEqual(["2k", "AN", 9, "club", null, null, false, false]);
    expect([numbersEdited(review.pieces[0]), postedSplits(review.pieces[0]), hasChanges(review, { ...review })]).toEqual([false, [105_000, 105_000, 105_000, 105_000], false]);
  });
  it("saves the same numbers back, and drops splits once the metres change", () => {
    const edited = open(post([segment()]));
    const same = editPayload(edited, edited.review, paths, ["me/s/g.jpg"]);
    expect(same).toMatchObject({ is_ranked: true, workout_label: "2k test", gallery_paths: ["me/s/g.jpg"], results: [{ segment_id: "a", distance_key: "2k", distance_m: 2000, time_ms: 420_000 }] });
    expect(same.segments[0]).toMatchObject({ id: "a", is_lead: true, was_edited: false, monitor_photo_path: "me/s/0.jpg" });
    expect(same.segments[0]).not.toHaveProperty("rep_times_ms");
    const shorter = R.patchPiece(edited.review, "a", (p) => withDistance(p, 1990, false));
    const saved = editPayload(edited, shorter, paths, []);
    expect([hasChanges(edited.review, shorter), saved.segments[0].was_edited, "splits_500_ms" in saved.segments[0], saved.results]).toEqual([true, true, false, []]);
  });
  it("keeps reps, one corrected to another distance too", () => {
    const { review } = open(post([reps]));
    const fixed = withRep(review.pieces[0], 1, { distanceM: 490, timeMs: 105_000, rate: 0 });
    const again = reviewOf(post([{ ...reps, was_edited: true, distance_m: fixed.distanceM, rep_distances_m: [500, 490, 500, 500] }]), new Map(), [], []).pieces[0];
    expect([postedReps(review.pieces[0]).length, postedReps(again).map((rep) => rep.distanceM), numbersEdited(again)]).toEqual([4, [500, 490, 500, 500], true]);
  });
  it("keeps a closed event only while the main piece stands", () => {
    const edited = open(post([segment()], { erg_event_id: "e" }));
    const slower = R.patchPiece(edited.review, "a", (p) => ({ ...p, timeMs: 421_000 }));
    expect([edited.review, slower, { ...edited.review, countsForEvent: false }].map((r) => editPayload(edited, r, paths, []).erg_event_id)).toEqual(["e", null, null]);
  });
});

it("Check your splits ranks reps, not an interval's total", () => {
  const rows = [{ distanceM: 1000, timeMs: 200_000, rate: 30 }, { distanceM: 1000, timeMs: 198_000, rate: 0 }];
  const sent = correction("s", { segmentId: "a", isInterval: true, isRanked: true, reps: rows, tests: STANDARD_TESTS }, rows);
  expect([sent.p_rep_rates, sent.p_results]).toEqual([[30, 0], [{ segment_id: "a", distance_key: "1k", distance_m: 1000, time_ms: 198_000, split_ms: 99_000, is_duration_based: false }]]);
});
