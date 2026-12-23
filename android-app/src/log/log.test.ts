import { describe, expect, it, vi } from "vitest";
vi.mock("expo-crypto", () => ({ randomUUID: () => crypto.randomUUID() }));
vi.mock("./photoFiles", () => ({ photoBytes: async () => new ArrayBuffer(1) }));
vi.mock("@/lib/supabase", () => ({ rowsOf: (answer: { data: unknown }) => answer.data }));
import { emptyFields, type MonitorFields } from "@/monitor/monitorParser";
import { monitorRow } from "@/monitor/monitorRow";
import { answerInterval, expectedReps, numbersEdited, postedReps, postedSplits, repsAreComplete, repsOf, withDistance, withRate, withRep, withSplit, withTime } from "./draft";
import { segmentRows, sessionRow, turnsPayload } from "./postSession";
import * as R from "./review";
import { accepts, isNewBest, looksLike, STANDARD_TESTS } from "./tests";

const sure = (value: number) => ({ value, confidence: 0.9 });
const fields = (distanceM: number, timeMs: number, more: Partial<MonitorFields> = {}): MonitorFields => ({ ...emptyFields(), distanceM: sure(distanceM), elapsedTimeMs: sure(timeMs), splitMs: sure(Math.round((timeMs * 500) / distanceM)), rate: sure(28), ...more });
const row = (distanceM: number, timeMs: number, number: number | null = null) => monitorRow({ distanceM, timeMs, splitMs: Math.round((timeMs * 500) / distanceM), rate: 28, number });
const live = () => R.startReview({ selfie: null, isLive: true, typed: false, workout: null });
const photo = (n: number) => ({ uri: `file://${n}.jpg` });
const add = (r: R.Review, n: number, f: MonitorFields, asPiece = false) => R.addPhoto(r, photo(n), f, null, asPiece);
const times = [100_000, 101_000, 102_000, 103_000];
const reps = fields(2000, 406_000, { isIntervalWorkout: true, repDistanceM: 500, repRows: times.map((t) => row(500, t)) });
const twoK = add(live(), 1, fields(2000, 422_400), true);

describe("tests and events", () => {
  it("needs a distance exactly, and allows a timed piece its finish line", () => {
    const [half, , two] = STANDARD_TESTS;
    expect([accepts(two, 2000, 1), accepts(two, 2001, 1), accepts(half, 500, 1)]).toEqual([true, false, true]);
    expect(accepts({ distanceM: null, durationMs: 1_800_000 }, 8000, 1_818_000)).toBe(true);
    expect(accepts({ distanceM: null, durationMs: 30_000 }, 200, 31_600)).toBe(false);
    expect(looksLike(2004, 1)?.key).toBe("2k");
  });
  it("counts a first result, and only a faster one after it", () => {
    const test = STANDARD_TESTS[2];
    const result = { distanceM: 2000, timeMs: 400 };
    expect([isNewBest(result, test, []), isNewBest(result, test, [{ distanceM: 2000, timeMs: 400 }]), isNewBest(result, test, [{ distanceM: 2000, timeMs: 401 }])]).toEqual([true, false, true]);
  });
});

describe("a piece", () => {
  it("works out the third of distance, time and split", () => {
    const piece = twoK.pieces[0];
    expect(piece.splitMs).toBe(105_600);
    expect(withSplit(piece, 105_000).timeMs).toBe(420_000);
    expect(withDistance(withSplit(piece, 105_000), 1000, true).timeMs).toBe(210_000);
    expect(withDistance(piece, 1000, false).splitMs).toBe(211_200);
    const typed = R.startReview({ selfie: null, isLive: false, typed: true, workout: null }).pieces[0];
    expect(withSplit(withTime(typed, 1_800_000), 120_000).distanceM).toBe(7500);
  });
  it("says edited only when the numbers differ from the photo's", () => {
    const piece = twoK.pieces[0];
    expect(numbersEdited(piece)).toBe(false);
    expect(numbersEdited(withTime(withTime(piece, 1000), 422_400))).toBe(false);
    expect(numbersEdited(withRate(piece, 30))).toBe(true);
  });
  it("posts reps only when every one is there", () => {
    const whole = add(live(), 1, reps).pieces[0];
    expect([expectedReps(whole), repsAreComplete(whole), postedReps(whole).length]).toEqual([4, true, 4]);
    const part = add(live(), 1, { ...reps, repRows: reps.repRows!.slice(0, 2) }).pieces[0];
    expect(postedReps(part)).toEqual([]);
  });
  it("moves the totals with a corrected rep", () => {
    const piece = withRep(add(live(), 1, reps).pieces[0], 0, { distanceM: 500, timeMs: 99_000, rate: 32 });
    expect([piece.timeMs, piece.rate, numbersEdited(piece), repsOf(piece)[0].timeMs]).toEqual([405_000, 29, true, 99_000]);
  });
  it("keeps a continuous piece's splits, and drops them if the metres change", () => {
    const piece = add(live(), 1, fields(2000, 406_000, { splitRows: times.map((t) => row(500, t)) })).pieces[0];
    expect(postedSplits(piece)).toEqual(times);
    expect(postedSplits(withDistance(piece, 1999, false))).toBeNull();
    const asReps = answerInterval(piece, true);
    expect([asReps.repDistanceM, postedReps(asReps).length, asReps.splitRows.length]).toEqual([500, 4, 0]);
  });
});

describe("Review", () => {
  it("joins the next screen of a workout, in order, whichever came first", () => {
    const later = { ...reps, repRows: [row(500, times[2], 3), row(500, times[3], 4)] };
    const first = fields(2000, 406_000, { splitRows: [row(500, times[0], 1), row(500, times[1], 2)] });
    const r = add(add(live(), 1, later), 2, first);
    expect(r.pieces).toHaveLength(1);
    expect(repsOf(r.pieces[0]).map((rep) => rep.timeMs)).toEqual(times);
    expect(r.pieces[0].screens.map((s) => s.photos[0].uri)).toEqual(["file://2.jpg", "file://1.jpg"]);
  });
  it("puts a photo without a monitor with the others, and back again", () => {
    let r = add(twoK, 2, emptyFields());
    expect([r.pieces.length, r.gallery.length]).toEqual([1, 1]);
    r = R.readAsMonitor(r, r.gallery[0].id);
    expect([r.pieces[1].label, r.gallery.length]).toEqual(["extra", 0]);
    r = R.moveToGallery(r, r.pieces[0].id);
    expect(R.readAsMonitor(r, r.gallery[0].id).pieces.at(-1)?.timeMs).toBe(422_400);
  });
  it("suggests a test for one piece but never for intervals", () => {
    expect(R.suggestedTest(twoK)?.key).toBe("2k");
    expect(R.suggestedTest(R.answerTest(twoK, false))).toBeNull();
    const yes = R.answerTest(twoK, true);
    expect([yes.zone, R.workoutLabel(yes), R.blocker(yes)]).toEqual(["AN", "2k test", null]);
    expect(R.suggestedTest(add(live(), 1, reps))).toBeNull();
    expect(R.results(add(live(), 1, reps)).map((x) => [x.key, x.timeMs])).toEqual([["500m", 100_000]]);
  });
  it("never ranks a typed-in session", () => {
    const r = R.startReview({ selfie: null, isLive: false, typed: true, workout: null });
    expect([R.isManual(r), R.isRanked(r), R.blocker(r)]).toEqual([true, false, "Enter a distance and time for every piece."]);
    expect(R.isManual(add(R.startReview({ selfie: null, isLive: false, typed: false, workout: null }), 1, fields(2000, 422_400)))).toBe(false);
  });
  it("sends what the iPhone sends", () => {
    const [piece] = twoK.pieces;
    expect(sessionRow(twoK, "me", "s", "2026-12-23", true)).toMatchObject({ type: "erg", workout_label: "UT2", total_distance_m: 2000, avg_split_ms: 105_600, avg_rate: 28, is_ranked: true, is_new_pb: true, photo_verified: true, caption: null });
    expect(segmentRows(twoK, "s", new Map([[piece.id, ["a/0.jpg", "a/0-1.jpg"]]]))[0]).toMatchObject({ is_lead: true, monitor_photo_path: "a/0.jpg", screen_photo_paths: ["a/0-1.jpg"], rep_times_ms: null, was_edited: false });
  });
});

describe("rowed in turns", () => {
  const start = R.setRowers(R.setInTurns({ ...add(live(), 1, reps), me: "me" }, true), ["me", "amy"]);
  it("goes round the rowers, and keeps a moved piece with its rower", () => {
    expect([R.offersTurns(start), R.turnOwners(start)]).toEqual([true, ["me", "amy", "me", "amy"]]);
    const moved = R.moveTurn(start, `${start.pieces[0].id}/0`, "amy");
    expect(R.turnOwners(moved)).toEqual(["amy", "amy", "me", "amy"]);
    expect(R.turnsProblem(R.setRowers(start, []))).toMatch(/at least one person/);
    expect(R.peopleOn(start)).toEqual(["amy"]);
  });
  it("makes one post each", () => {
    const { rowers } = turnsPayload({ ...start, caption: "Hard" }, "me", "g", new Map([[start.pieces[0].id, ["g/0.jpg"]]]), "2026-12-23", new Set(["amy"]));
    expect(rowers.map((x) => [x.user_id, x.segment.distance_m, x.segment.rep_times_ms, x.results[0].time_ms])).toEqual([["me", 1000, [100_000, 102_000], 100_000], ["amy", 1000, [101_000, 103_000], 101_000]]);
    expect(rowers[0]).toMatchObject({ caption: "Hard", workout_label: "UT2", visibility: "everyone" });
    expect(rowers[1]).not.toHaveProperty("caption");
  });
});
