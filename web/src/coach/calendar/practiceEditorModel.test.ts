import { describe, expect, it } from "vitest";
import type { PlanErgPiece, PlanExercise } from "../rules/calendarTypes";
import { at, practice } from "../rules/testFixtures";
import {
  audienceCount, ergFrom, ergFields, exerciseFields, exerciseFrom, moveEntry, newEntry, newState, planProblem, problem,
  repeatDayText, snapshot, stateFrom, swapEntries, titles, toDraft, withStart,
} from "./practiceEditorModel";

const exercise = (): PlanExercise => ({ type: "exercise", name: "Back squat", sets: 3, reps: 8, unit: "reps", load: null, note: null });
const entries = (...names: string[]) => names.map((name) => newEntry({ ...exercise(), name }));

// Carried from PlanRulesTests (the editor's two cases), under the same names.
describe("the editor's rules", () => {
  it("aWeightsOrMixedSessionNeedsSomethingInItsPlan", () => {
    expect(planProblem("weights", [])).toBe("Add at least one exercise.");
    expect(planProblem("mixed", [])).toBe("Add at least one exercise or erg piece.");
    expect(planProblem("practice", [])).toBeNull();
    expect(planProblem("weights", [exercise()])).toBeNull();
  });

  it("weightsAndCircuitsHaveTheirOwnOptions", () => {
    expect(titles).not.toContain("Weights");
    expect(titles).not.toContain("Circuits");
  });
});

describe("a new practice", () => {
  it("startsAtHalfPastSixAndEndsTwoHoursLater", () => {
    const s = newState(at(2026, 12, 14, 15));
    expect([s.start, s.end]).toEqual(["06:30", "08:30"]);
    expect(s.title).toBe("");
    expect(s.repeats).toBe(false);
    expect(s.repeatUntil).toEqual(at(2027, 2, 8));
    expect(s.remind).toBe(true);
  });

  it("aWeightsOrMixedSessionStartsWithItsOwnTitle", () => {
    expect(newState(at(2026, 12, 14), "weights").title).toBe("Weights");
    expect(newState(at(2026, 12, 14), "mixed").title).toBe("Circuits");
  });

  it("aLateStartEndsAtTheEndOfTheDay", () => {
    expect(withStart(newState(at(2026, 12, 14)), "23:00").end).toBe("23:59");
  });

  it("anEndNotAfterTheStartIsAProblem", () => {
    const s = { ...newState(at(2026, 12, 14)), end: "06:30" };
    expect(problem(s, true)).toBe("It has to end after it starts.");
  });

  it("aRepeatUntilBeforeTheFirstDayIsAProblemForANewOneOnly", () => {
    const s = { ...newState(at(2026, 12, 14)), repeats: true, repeatUntil: at(2026, 12, 13) };
    expect(problem(s, true)).toBe("Repeat until a day on or after the first practice.");
    expect(problem(s, false)).toBeNull();
  });

  it("theDraftRepeatsOnlyWhenNewAndTurnedOn", () => {
    const on = { ...newState(at(2026, 12, 14)), repeats: true };
    expect(toDraft(on, true).repeatUntil).toEqual(on.repeatUntil);
    expect(toDraft(on, false).repeatUntil).toBeNull();
    expect(toDraft(newState(at(2026, 12, 14)), true).repeatUntil).toBeNull();
    expect(toDraft(on, true)).toMatchObject({ startsAt: at(2026, 12, 14, 6, 30), endsAt: at(2026, 12, 14, 8, 30), kind: "practice" });
  });

  it("namesTheDayItRepeatsOn", () => {
    expect(repeatDayText(at(2026, 12, 15))).toBe("On Tuesdays");
  });

  it("countsTheWholeClubOrTheUnionOfTheSquads", () => {
    const squads = [{ id: "a", name: "A", memberIds: ["1", "2"] }, { id: "b", name: "B", memberIds: ["2", "3"] }];
    const s = newState(at(2026, 12, 14));
    expect(audienceCount(s, squads, 40)).toBe(40);
    expect(audienceCount({ ...s, squadIds: ["a", "b"] }, squads, 40)).toBe(3);
  });
});

describe("an existing practice", () => {
  it("opensWithEverythingFilledIn", () => {
    const p = practice(at(2026, 12, 14, 18), { title: "Circuits", place: "Gym", kind: "mixed", rounds: 3, squadIds: ["a"], remind: false, series: true });
    const s = stateFrom(p, practice(at(2027, 1, 25, 18)));
    expect(s).toMatchObject({ title: "Circuits", place: "Gym", start: "18:00", end: "19:30", kind: "mixed", rounds: 3, squadIds: ["a"], remind: false, repeats: true });
    expect(s.repeatUntil).toEqual(at(2027, 1, 25));
    expect(stateFrom(p, null).repeats).toBe(false);
  });

  it("unchangedIsTheSameSnapshotAndAChangeIsNot", () => {
    const s = newState(at(2026, 12, 14));
    expect(snapshot(s)).toBe(snapshot({ ...s }));
    expect(snapshot(s)).not.toBe(snapshot({ ...s, place: "Boathouse" }));
  });
});

describe("the plan", () => {
  it("swapsNeighboursAndStopsAtTheEnds", () => {
    const [a, b, c] = entries("a", "b", "c");
    expect(swapEntries([a, b, c], 0, 1).map((e) => e.id)).toEqual([b.id, a.id, c.id]);
    expect(swapEntries([a, b, c], 0, -1)).toEqual([a, b, c]);
    expect(swapEntries([a, b, c], 2, 1)).toEqual([a, b, c]);
  });

  it("aDraggedItemTakesTheTargetsPlace", () => {
    const [a, b, c] = entries("a", "b", "c");
    expect(moveEntry([a, b, c], c.id, a.id).map((e) => e.id)).toEqual([c.id, a.id, b.id]);
    expect(moveEntry([a, b, c], a.id, a.id)).toEqual([a, b, c]);
  });
});

describe("an exercise", () => {
  const fields = (o = {}) => ({ ...exerciseFields(null), name: "Back squat", ...o });
  it("needsANameOfFortyCharactersOrFewer", () => {
    expect(exerciseFrom(fields({ name: "  " }))).toBeNull();
    expect(exerciseFrom(fields({ name: "x".repeat(41) }))).toBeNull();
    expect(exerciseFrom(fields({ name: " Back squat " }))?.name).toBe("Back squat");
  });

  it("readsTheLoadWithinItsRange", () => {
    expect(exerciseFrom(fields({ loadKind: "kg", loadText: "42,5" }))?.load).toEqual({ kind: "kg", value: 42.5 });
    expect(exerciseFrom(fields({ loadKind: "kg", loadText: "600" }))).toBeNull();
    expect(exerciseFrom(fields({ loadKind: "percent", loadText: "0" }))).toBeNull();
    expect(exerciseFrom(fields({ loadKind: "percent", loadText: "70" }))?.load).toEqual({ kind: "percent", value: 70 });
    expect(exerciseFrom(fields({ loadKind: "bodyweight" }))?.load).toEqual({ kind: "bodyweight", value: null });
    expect(exerciseFrom(fields({ loadKind: "kg", loadText: "" }))).toBeNull();
    expect(exerciseFrom(fields({ loadKind: null, loadText: "9" }))?.load).toBeNull();
  });

  it("keepsAnEmptyNoteOutAndCutsALongOneAtOneHundredAndTwenty", () => {
    expect(exerciseFrom(fields({ note: "  " }))?.note).toBeNull();
    expect(exerciseFrom(fields({ note: "n".repeat(130) }))?.note).toHaveLength(120);
  });
});

describe("an erg piece", () => {
  const f = (o = {}) => ({ ...ergFields(null), ...o });
  it("takesATimeFromTenSecondsToTwoHours", () => {
    expect(ergFrom(f({ timeMs: 1_200_000 }))).toEqual({ type: "erg", measure: "time", value: 1_200_000, rate: null, note: null });
    expect(ergFrom(f({ timeMs: 9_000 }))).toBeNull();
    expect(ergFrom(f({ timeMs: 7_200_001 }))).toBeNull();
    expect(ergFrom(f({}))).toBeNull();
  });

  it("takesADistanceFromOneHundredToOneHundredThousandMetres", () => {
    const d = (text: string) => f({ measure: "distance", distanceText: text });
    expect(ergFrom(d("2000"))?.value).toBe(2000);
    expect(ergFrom(d("99"))).toBeNull();
    expect(ergFrom(d("100001"))).toBeNull();
    expect(ergFrom(d("20.5"))).toBeNull();
  });

  it("takesARateOfFourteenToFifty", () => {
    expect(ergFrom(f({ timeMs: 1_200_000, rateText: "20" }))?.rate).toBe(20);
    expect(ergFrom(f({ timeMs: 1_200_000, rateText: "13" }))).toBeNull();
    expect(ergFrom(f({ timeMs: 1_200_000, rateText: "51" }))).toBeNull();
  });

  it("readsAStoredPieceBack", () => {
    const piece: PlanErgPiece = { type: "erg", measure: "distance", value: 2000, rate: 24, note: "UT2" };
    expect(ergFrom(ergFields(piece))).toEqual(piece);
  });
});
