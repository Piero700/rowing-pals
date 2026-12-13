import { describe, expect, it } from "vitest";
import type { RowerDayChipModel } from "./calendarTypes";
import * as RowerCalendarRules from "./rowerCalendarRules";
import { at, event, plus, practice as makePractice, water as makeWater } from "./testFixtures";

// The rower's month with the week opened (decision 115): which mark a session's chip shows, its icon,
// how many chips fit in a day and their order; and the wide Calendar's default detail (decision 118).
const chip = (time: string | null, kind: RowerDayChipModel["kind"] = { type: "session", icon: "stopwatch" }): RowerDayChipModel =>
  ({ time, kind, mark: { type: "none" } });

describe("rower calendar rules", () => {
  it("anAnswerShowsUntilTheRegisterIsTaken", () => {
    expect(RowerCalendarRules.mark("going", null, false)).toEqual({ type: "available" });
    expect(RowerCalendarRules.mark("cant", null, false)).toEqual({ type: "cant" });
    expect(RowerCalendarRules.mark(null, null, false)).toEqual({ type: "open" });
    expect(RowerCalendarRules.mark("going", "absent", true)).toEqual({ type: "missed" });
    expect(RowerCalendarRules.mark(null, "late", true)).toEqual({ type: "attended" });
    expect(RowerCalendarRules.mark(null, null, true)).toEqual({ type: "none" });
  });

  it("eachKindOfSessionHasItsIcon", () => {
    const p = (title: string, kind: "practice" | "weights" | "mixed" = "practice") => makePractice(new Date(1_800_000_000_000), { title, kind });
    expect(RowerCalendarRules.icon(p("Weights", "weights"))).toBe("dumbbell");
    expect(RowerCalendarRules.icon(p("Circuits", "mixed"))).toBe("dumbbell");
    expect(RowerCalendarRules.icon(p("Water"))).toBe("water");
    expect(RowerCalendarRules.icon(p("Erg"))).toBe("stopwatch");
  });

  it("aDayShowsThreeChipsAndCountsTheRest", () => {
    const four = ["06:30", "12:00", "17:00", "19:00"].map((t) => chip(t));
    const visible = RowerCalendarRules.visible(four);
    expect(visible.shown).toHaveLength(3);
    expect(visible.overflow).toBe(1);
    expect(RowerCalendarRules.visible(four.slice(0, 2)).overflow).toBe(0);
  });

  it("aRaceComesFirstThenTheSessionsByTime", () => {
    const start = new Date(1_800_000_000_000);
    const race = chip(null, { type: "race" });
    const ordered = RowerCalendarRules.orderedChips([race], [[plus(start, 60), chip("08:00")], [start, chip("07:00")]]);
    expect(ordered.map((c) => c.time)).toEqual([null, "07:00", "08:00"]);
    expect(ordered[0].kind).toEqual({ type: "race" });
  });

  // MARK: - The rower Calendar's default detail

  const date = (d: number, h: number, m = 0) => at(2026, 12, d, h, m);
  const practice = (start: Date, minutes = 90) => makePractice(start, { minutes, title: "Erg", place: null });

  it("theNextUpcomingPracticeIsTheDefault", () => {
    const past = practice(date(14, 7));
    const next = practice(date(15, 7));
    const later = practice(date(16, 7));
    const route = RowerCalendarRules.defaultDetail([later, past, next], [], [event("2026-12-20")], date(14, 19));
    expect(route).toEqual({ kind: "practice", id: next.id });
  });

  it("aPracticeUnderwayStillCounts", () => {
    const underway = practice(date(14, 18), 90);
    expect(RowerCalendarRules.defaultDetail([underway], [], [], date(14, 18, 30))).toEqual({ kind: "practice", id: underway.id });
  });

  it("withNoPracticeLeftTheNextEventIsTheDefault", () => {
    const over = practice(date(14, 7));
    const soon = event("2026-12-19");
    const later = event("2026-12-27");
    expect(RowerCalendarRules.defaultDetail([over], [], [later, soon], date(14, 19))).toEqual({ kind: "event", id: soon.id });
  });

  it("anEventAlreadyOverIsNotTheDefault", () => {
    const over = event("2026-12-10", "2026-12-12");
    expect(RowerCalendarRules.defaultDetail([], [], [over], date(14, 9))).toBeNull();
  });

  it("nothingComingUpIsNoDefault", () => {
    expect(RowerCalendarRules.defaultDetail([], [], [], date(14, 9))).toBeNull();
  });

  it("aWaterSessionIsTheLastResort", () => {
    const session = makeWater(date(15, 7), { endsAt: plus(date(15, 7), 120) });
    expect(RowerCalendarRules.defaultDetail([], [session], [], date(14, 9))).toEqual({ kind: "rowerWaterSession", id: session.id });
  });

  it("wideDefaultIsThePracticeNotItsWater", () => {
    const start = date(14, 6);
    const p = makePractice(start, { minutes: 60, title: "Water", place: null });
    const session = makeWater(start, { practiceId: p.id, endsAt: plus(start, 120) });
    // 07:30: the practice has finished but its boats' session runs to 08:00.
    expect(RowerCalendarRules.defaultDetail([p], [session], [], plus(start, 90))).toBeNull();
    expect(RowerCalendarRules.defaultDetail([p], [session], [], start)).toEqual({ kind: "practice", id: p.id });
  });

  // MARK: Boats inside the practice (decision 123)

  const boat = { name: "M1 four", boatType: "4-" as const };

  it("foldedDetailShowsSeat", () => {
    const row = { session: { id: "w-1" }, myBoat: boat, mySeat: 4, boatCount: 0 };
    expect(RowerCalendarRules.foldedDetail(row)).toBe("You’re at stroke in M1 four");
  });

  it("foldedDetailWithoutSeat", () => {
    const row = { session: { id: "w-1" }, myBoat: null, mySeat: null, boatCount: 3 };
    expect(RowerCalendarRules.foldedDetail(row)).toBe("Boats planned");
  });

  it("theSeatPhraseNamesTheSeat", () => {
    expect(RowerCalendarRules.seatPhrase(0, "8+")).toBe("You’re coxing");
    expect(RowerCalendarRules.seatPhrase(1, "1x")).toBe("You’re in");
    expect(RowerCalendarRules.seatPhrase(1, "4-")).toBe("You’re at bow in");
    expect(RowerCalendarRules.seatPhrase(2, "4-")).toBe("You’re in seat 2 in");
  });

  it("theUnfoldedDetailCountsBoats", () => {
    const row = (boatCount: number) => ({ session: { id: "w" }, myBoat: null, mySeat: null, boatCount });
    expect(RowerCalendarRules.waterDetail(row(0))).toBe("No boats yet");
    expect(RowerCalendarRules.waterDetail(row(1))).toBe("1 boat");
    expect(RowerCalendarRules.waterDetail(row(3))).toBe("3 boats");
  });
});
