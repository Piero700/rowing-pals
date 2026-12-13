// The picker functions of CrewBoatViewModel (Swift has no CrewBoatViewModel test file; the cases are the brief's).
import { describe, expect, it } from "vitest";
import type { Prediction } from "../../paceEngine";
import type { ClubMember } from "./calendarTypes";
import type { CandidateInputs, CrewDraft } from "./crewPicker";
import {
  availabilityCaption, candidates, changeRigging, changeType, choose, empty, flip, newCrewDraft, pickerTitle, setupOf, swap,
  problem, unansweredCount, unansweredNote, withFirst,
} from "./crewPicker";

const member = (id: string, displayName: string, side: ClubMember["side"]): ClubMember => ({
  id, displayName, side, gender: null, category: null,
});
const inputs = (members: ClubMember[], over: Partial<CandidateInputs> = {}): CandidateInputs => ({
  members, roster: new Map(), available: null, cant: new Map(), otherBoats: new Map(), ...over,
});
const draftAt = (seat: number | null, over: Partial<CrewDraft> = {}): CrewDraft => ({ ...newCrewDraft("4-"), selectedSeat: seat, ...over });
const prediction = (confidenceScore: Prediction["confidenceScore"], seconds: number | null) =>
  ({ confidenceScore, predictedTotalTimeSeconds: seconds }) as Prediction;

describe("crew picker", () => {
  it("candidateWithoutPredictionShowsNoTime", () => {
    const list = candidates(
      draftAt(2),
      inputs([member("a", "Ann", "stroke")], { roster: new Map([["a", { category: "novice", prediction: null }]]) }),
    );
    expect(list[0].detail).toBe("Novice · Stroke side");
    expect(list[0].detail).not.toContain("2k pred.");
  });

  it("candidateWithShowablePredictionShowsTheTime", () => {
    const roster = new Map([
      ["a", { category: "senior" as const, prediction: prediction("High", 421) }],
      ["b", { category: "senior" as const, prediction: prediction("Insufficient Data", 421) }],
    ]);
    const list = candidates(draftAt(2), inputs([member("a", "Ann", "both"), member("b", "Bea", null)], { roster }));
    expect(list.find((c) => c.member.id === "a")?.detail).toBe("Senior · Both sides · 2k pred. 7:01");
    expect(list.find((c) => c.member.id === "b")?.detail).toBe("Senior");
  });

  it("candidatesOrderNotInBoatThenUnblockedThenFitsThenName", () => {
    // Seat 2 of a stroke-rigged four is stroke side.
    const members = [
      member("in", "Aaron", "stroke"), member("blocked", "Bea", "stroke"), member("off", "Cara", "bow"),
      member("zed", "Zoe", "stroke"), member("amy", "amy", "stroke"),
    ];
    const draft = draftAt(2, { seats: new Map([[1, "in"]]) });
    const list = candidates(draft, inputs(members, { otherBoats: new Map([["blocked", "W1 four"]]) }));
    expect(list.map((c) => c.member.id)).toEqual(["amy", "zed", "off", "blocked", "in"]);
    expect(list[3].blockedReason).toBe("In W1 four");
    expect(list[4].currentSeat).toBe(1);
  });

  it("candidatesHideTheUnansweredAndShowWhyThoseWhoCantAreBlocked", () => {
    const members = [member("a", "Ann", "both"), member("b", "Bea", "both"), member("c", "Cy", "both")];
    const inp = inputs(members, { available: new Set(["a"]), cant: new Map([["b", "Away"], ["c", null]]) });
    const list = candidates(draftAt(2), inp);
    expect(list.map((c) => c.blockedReason)).toEqual([null, "Can’t make it · “Away”", "Can’t make it"]);
    expect(candidates(draftAt(2), { ...inp, cant: new Map() }).map((c) => c.member.id)).toEqual(["a"]);
  });

  it("aCoxIsFitsForTheCoxSeatAndTaggedInARowingSeat", () => {
    const members = [member("c", "Kate", "cox"), member("r", "Rob", "both")];
    expect(candidates(draftAt(0, { type: "4+" }), inputs(members)).map((c) => [c.member.id, c.fits, c.isCox])).toEqual([
      ["c", true, false], ["r", false, false],
    ]);
    expect(candidates(draftAt(2), inputs(members)).map((c) => [c.member.id, c.fits, c.isCox])).toEqual([
      ["r", true, false], ["c", false, true],
    ]);
    expect(candidates(draftAt(null), inputs(members))).toEqual([]);
  });

  it("pickerTitleNamesTheSeatAndItsSide", () => {
    expect(pickerTitle(draftAt(2))).toBe("Choose for seat 2 · stroke side");
    expect(pickerTitle(draftAt(4))).toBe("Choose for stroke seat · stroke side");
    expect(pickerTitle(draftAt(0, { type: "4+" }))).toBe("Choose for cox");
    expect(pickerTitle(draftAt(1, { type: "1x" }))).toBe("Choose for seat");
    expect(pickerTitle(draftAt(null))).toBeNull();
  });

  it("unansweredNoteAgreesWithTheCount", () => {
    expect(unansweredNote(0)).toBeNull();
    expect(unansweredNote(1)).toBe("Only rowers who said they can make it are offered. 1 hasn’t answered yet.");
    expect(unansweredNote(4)).toBe("Only rowers who said they can make it are offered. 4 haven’t answered yet.");
    const members = [member("a", "A", null), member("b", "B", null), member("c", "C", null), member("d", "D", null)];
    const base = { members, cant: new Map([["b", null]]), otherBoats: new Map([["c", "M1"]]) };
    expect(unansweredCount({ ...base, available: new Set(["a"]) })).toBe(1);
    expect(unansweredCount({ ...base, available: null })).toBeNull();
  });

  it("chooseMovesToNextEmpty", () => {
    let draft = draftAt(1);
    draft = choose(draft, "a");
    expect(draft.seats.get(1)).toBe("a");
    expect(draft.selectedSeat).toBe(2);
    draft = choose(draft, "b");
    draft = choose(draft, "c");
    draft = choose(draft, "d");
    // Full: the chosen seat stays where it was.
    expect(draft.selectedSeat).toBe(4);
  });

  it("chooseSwapsSomeoneAlreadyInTheBoat", () => {
    let draft = draftAt(1, { seats: new Map([[1, "a"], [2, "b"]]) });
    draft = { ...draft, selectedSeat: 2 };
    draft = choose(draft, "a");
    expect(draft.seats.get(2)).toBe("a");
    expect(draft.seats.get(1)).toBe("b");
    // Moving into an empty seat leaves the old one empty.
    const moved = choose({ ...draftAt(3), seats: new Map([[1, "a"]]) }, "a");
    expect(moved.seats.has(1)).toBe(false);
    expect(moved.seats.get(3)).toBe("a");
  });

  it("emptyAndSwap", () => {
    const draft = draftAt(2, { seats: new Map([[1, "a"], [2, "b"]]) });
    expect([...empty(draft).seats]).toEqual([[1, "a"]]);
    expect([...swap(draft, 1, 2).seats]).toEqual([[1, "b"], [2, "a"]]);
    const toEmpty = swap(draft, 2, 3);
    expect(toEmpty.seats.has(2)).toBe(false);
    expect(toEmpty.seats.get(3)).toBe("b");
    expect(swap(draft, 1, 1)).toBe(draft);
  });

  it("changeTypeDropsSeats", () => {
    const draft = draftAt(4, { type: "4+", seats: new Map([[1, "a"], [4, "b"], [0, "c"]]) });
    const pair = changeType(draft, "2-");
    expect([...pair.seats]).toEqual([[1, "a"]]);
    expect(pair.selectedSeat).toBeNull();
    const eight = changeType(draft, "8+");
    expect([...eight.seats].map(([s]) => s)).toEqual([1, 4, 0]);
    expect(eight.selectedSeat).toBe(4);
  });

  it("changeTypeRestartsCustomSidesFromTheStandardRig", () => {
    const custom = changeRigging(draftAt(null), "custom");
    expect(custom.sides).toBe("BSBS");
    expect(changeType(custom, "2-").sides).toBe("BS");
    expect(changeType(custom, "2x").sides).toBeNull();
  });

  it("changeRiggingKeepsOrDropsSides", () => {
    const bow = changeRigging(draftAt(null), "bow");
    expect(changeRigging(bow, "custom").sides).toBe("SBSB");
    expect(changeRigging(changeRigging(bow, "custom"), "stroke").sides).toBeNull();
    const flipped = flip(draftAt(null), 1);
    expect(flipped.rigging).toBe("custom");
    expect(flipped.sides).toBe("SSBS");
    expect(setupOf(flipped)).toEqual({ type: "4-", rigging: "custom", sides: "SSBS" });
    // Same rigging: untouched.
    expect(changeRigging(flipped, "custom")).toBe(flipped);
  });
});

describe("crewing screen rules", () => {
  it("availabilityCaptionNamesTheSessionsDayAndTime", () => {
    const startsAt = new Date(2026, 11, 19, 7, 0);
    expect(availabilityCaption({ startsAt }, true)).toBe("Available Sat 07:00");
    expect(availabilityCaption({ startsAt }, false)).toBeNull();
    expect(availabilityCaption(null, true)).toBeNull();
  });

  it("problemAsksForAName", () => {
    expect(problem("")).toBe("Give the boat a name.");
    expect(problem("   ")).toBe("Give the boat a name.");
    expect(problem(" M1 four ")).toBeNull();
  });

  it("withFirstPutsTheChosenRowersAtTheTopInTheOrderGiven", () => {
    const members = [member("a", "Ann", "stroke"), member("b", "Bea", "stroke"), member("c", "Cy", "stroke"), member("d", "Di", "stroke")];
    const list = candidates(draftAt(2, { seats: new Map([[1, "a"]]) }), inputs(members, { otherBoats: new Map([["b", "W1 four"]]) }));
    expect(list.map((c) => c.member.id)).toEqual(["c", "d", "b", "a"]);
    // Bea is blocked and Ann is seated: they stay where the picker put them.
    expect(withFirst(list, ["d", "b", "a", "c"]).map((c) => c.member.id)).toEqual(["d", "c", "b", "a"]);
    expect(withFirst(list, []).map((c) => c.member.id)).toEqual(["c", "d", "b", "a"]);
  });
});
