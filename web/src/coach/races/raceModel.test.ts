import { describe, expect, it } from "vitest";
import {
  brCheck, brText, canDrive, closingSoon, crewIds, entryRows, feeText, leavesText, notOnFee, parsePounds, poundsInput, poundsText, raceForSquad,
  raceNeedLines, raceRow, remindBrLabel, remindBrLink, seasonText, splitRaces, travelPlan, vehicleTitle,
  type Person, type Race, type RaceBoat, type RaceData, type Vehicle,
} from "./raceModel";

const today = new Date(2026, 11, 28); // Mon 28 Dec 2026
const person = (id: string, name: string, category: Person["category"] = "senior"): [string, Person] => [id, { id, name, category }];
const people = new Map([
  person("ann", "Ann Ash"), person("ben", "Ben Burr"), person("cal", "Cal Cole"), person("eve", "Eve Elm"), person("fay", "Fay Fox"),
  person("nov", "Nia Novice", "novice"), person("cox", "Ola Park"), person("jo", "Jo Kay"),
]);
const race = (over: Partial<Race> = {}): Race => ({
  id: "cam", clubId: "c", name: "Head of the Cam", firstDay: "2027-01-23", lastDay: "2027-01-23", place: "Cambridge", squadIds: [],
  entriesCloseOn: "2027-01-08", entryFeePence: 1200, travelPublishedAt: null, ...over,
});
const boat = (id: string, name: string, ids: string[], over: Partial<RaceBoat> = {}): RaceBoat => ({
  id, eventId: "cam", sessionId: "ws", name, boatType: "4+", fleetItemId: null, seats: ids.map((userId, seat) => ({ seat, userId })), ...over,
});
const vehicle = (over: Partial<Vehicle>): Vehicle => ({
  id: "v", eventId: "cam", kind: "car", label: null, driverId: null, seats: 4, leavesAt: null, leavesFrom: null, loadAt: null, note: null,
  position: 0, boatIds: [], itemIds: [], ...over,
});

describe("money", () => {
  it("poundsTextShowsPenceOnlyWhenThereAreAny", () => {
    expect(poundsText(1200)).toBe("£12");
    expect(poundsText(1250)).toBe("£12.50");
    expect(poundsText(108000)).toBe("£1,080");
    expect(poundsText(5)).toBe("£0.05");
  });
  it("parsePoundsReadsWhatACoachTypes", () => {
    expect(parsePounds("12")).toBe(1200);
    expect(parsePounds(" £12.5 ")).toBe(1250);
    expect(parsePounds("1,080")).toBe(108000);
    expect(parsePounds("")).toBeNull();
    expect(parsePounds("twelve")).toBeUndefined();
    expect(parsePounds("12.345")).toBeUndefined();
    expect(poundsInput(1250)).toBe("12.50");
    expect(poundsInput(null)).toBe("");
  });
});

describe("British Rowing numbers", () => {
  const numbers = new Map([["ann", "AB123"], ["ben", "CD456"]]);
  it("countsOnlyThoseTheClubNeedsANumberFrom", () => {
    const check = brCheck(["ann", "ben", "eve", "nov"], people, numbers, { senior: true, novice: false });
    expect(check.missing.map((p) => p.name)).toEqual(["Eve Elm"]);
    expect(brText(check)).toEqual({ text: "1 missing", tone: "warn" });
  });
  it("aNoviceCrewWithoutNumbersIsNotNeededYet", () => {
    expect(brText(brCheck(["nov"], people, numbers, { senior: true, novice: false }))).toEqual({ text: "Not needed", tone: "faint" });
  });
  it("everyoneWithANumberIsATick", () => {
    expect(brText(brCheck(["ann", "ben"], people, numbers, {}))).toEqual({ text: "✓ All 2", tone: "ok" });
    expect(brText(brCheck(["ann", "ben"], people, numbers, {}), false).text).toBe("✓ All");
  });
  it("withNoRulesASeniorNeedsOneAndANoviceDoesNot", () => {
    expect(brCheck(["eve", "nov"], people, new Map(), {}).missing.map((p) => p.id)).toEqual(["eve"]);
  });
  it("remindsByFirstName", () => {
    expect(remindBrLabel(["Eve Elm", "Fay Fox"])).toBe("Remind Eve Elm and Fay Fox to add their numbers");
    expect(remindBrLabel(["Eve Elm"])).toBe("Remind Eve Elm to add their number");
    expect(remindBrLabel(["A", "B", "C", "D"])).toBe("Remind the 4 to add their number");
    expect(decodeURIComponent(remindBrLink(["Eve Elm", "Fay Fox"], "Head of the Cam")))
      .toBe("https://wa.me/?text=Hi Eve and Fay, can you add your British Rowing number in Rowing Pals before Head of the Cam? rowingpals.com/go");
  });
});

describe("entries", () => {
  it("rowsSayEnteredCategoryNumbersAndFee", () => {
    const rows = entryRows(
      [boat("w8", "W8+", ["ann", "eve", "fay"], { fleetItemId: "bure" }), boat("m8b", "M8+ B", [])],
      new Map([["w8", { boatId: "w8", category: "Senior · IM3", enteredAt: new Date() }]]), people, new Map([["ann", "X"]]), {}, 1200,
      new Map([["bure", { id: "bure", kind: "boat", name: "Bure", boatType: "8+", condition: "ok" }]]),
    );
    expect(rows[0]).toMatchObject({ hull: "Bure", crewed: true, category: "Senior · IM3", entered: true, feePence: 3600 });
    expect(rows[0].br.missing).toHaveLength(2);
    expect(rows[1]).toMatchObject({ crewed: false, entered: false, feePence: null });
  });
  it("feeTextSaysHowManyHavePaid", () => {
    const fee = { id: "f", eventId: "cam", members: [
      { userId: "a", status: "paid" as const }, { userId: "b", status: "owed" as const }, { userId: "c", status: "waived" as const }, { userId: "d", status: "declined" as const },
    ] };
    expect(feeText(fee, 1200, 1)).toEqual({ text: "2 of 3 paid", tone: "warn" });
    expect(feeText({ ...fee, members: [{ userId: "a", status: "paid" }] }, 1200, 1)).toEqual({ text: "✓ All paid", tone: "ok" });
    expect(feeText(null, 1200, 2)).toEqual({ text: "Not in Payments yet", tone: "faint" });
    expect(feeText(null, null, 2).text).toBe("–");
    expect(notOnFee([boat("a", "A", ["ann", "ben"])], { ...fee, members: [{ userId: "ann", status: "owed" }] })).toEqual(["ben"]);
  });
});

describe("the Races list", () => {
  const data = (over: Partial<RaceData> = {}): RaceData => ({
    races: [race()], people, rules: {}, fees: new Map(), vehicles: new Map(), numbers: new Map([["ann", "X"], ["ben", "Y"], ["cal", "Z"]]),
    boats: [boat("m8", "M8+ A", ["ann", "ben"]), boat("w8", "W8+", ["eve", "fay", "cal"]), boat("nm4", "NM4+", ["nov"]), boat("m8b", "M8+ B", [])],
    entries: new Map([["m8", { boatId: "m8", category: null, enteredAt: new Date() }]]),
    ...over,
  });
  it("aRaceRowSaysWhatStillNeedsDoing", () => {
    const row = raceRow(race(), data(), today);
    expect(row.crews).toBe(3);
    expect(row.enteredText).toEqual({ text: "1 of 3", tone: "warn" });
    expect(row.closes).toEqual({ text: "Fri 8 Jan", tone: "warn" });
    expect(row.br).toEqual({ text: "2 missing", tone: "warn" });
    expect(row.fees).toEqual({ text: "Not in Payments yet", tone: "faint" });
    expect(row.travel).toEqual({ text: "Not started", tone: "faint" });
  });
  it("aRaceFarOffIsQuietAndAClosedOneSaysClosed", () => {
    expect(raceRow(race({ entriesCloseOn: "2027-02-20" }), data(), today).enteredText.tone).toBe("faint");
    expect(raceRow(race({ entriesCloseOn: "2026-12-01" }), data(), today).closes).toEqual({ text: "Closed", tone: "faint" });
    expect(raceRow(race({ travelPublishedAt: new Date() }), data(), today).travel.text).toBe("✓ Published");
    expect(raceRow(race(), data({ vehicles: new Map([["cam", 2]]) }), today).travel).toEqual({ text: "Not published", tone: "warn" });
    expect(raceRow(race(), data({ boats: [] }), today).enteredText.text).toBe("No crews yet");
  });
  it("splitsComingUpFromPast", () => {
    const { coming, past } = splitRaces([race({ id: "a", firstDay: "2027-02-01", lastDay: "2027-02-01" }), race({ id: "b", firstDay: "2026-12-28", lastDay: "2026-12-28" }),
      race({ id: "c", firstDay: "2026-11-01", lastDay: "2026-11-01" }), race({ id: "d", firstDay: "2026-12-01", lastDay: "2026-12-01" })], today);
    expect(coming.map((r) => r.id)).toEqual(["b", "a"]);
    expect(past.map((r) => r.id)).toEqual(["d", "c"]);
  });
  it("aSquadSeesWholeClubRacesAndItsOwn", () => {
    expect(raceForSquad(race(), "s1")).toBe(true);
    expect(raceForSquad(race({ squadIds: ["s2"] }), "s1")).toBe(false);
    expect(raceForSquad(race({ squadIds: ["s2"] }), "all")).toBe(true);
  });
  it("theSeasonStartsInSeptember", () => {
    expect(seasonText(today)).toBe("2026/27 season");
    expect(seasonText(new Date(2027, 2, 1))).toBe("2026/27 season");
    expect(seasonText(new Date(2027, 8, 1))).toBe("2027/28 season");
  });
  it("closingSoonIsTheNextFortnight", () => {
    expect(closingSoon("2027-01-11", today)).toBe(true);
    expect(closingSoon("2027-01-12", today)).toBe(false);
    expect(closingSoon("2026-12-27", today)).toBe(false);
    expect(closingSoon(null, today)).toBe(false);
  });

  it("needsDoingLinesForClosingEntriesAndMissingNumbers", () => {
    const lines = raceNeedLines(data(), today);
    expect(lines).toEqual([
      expect.objectContaining({
        kind: "raceEntriesClosing", eventId: "cam", name: "Head of the Cam", text: "Entries close Fri 8 Jan · W8+ and NM4+ not entered yet",
        fixLabel: "Open entries", link: "/races/cam?tab=entries", boatIds: ["w8", "nm4"],
      }),
      expect.objectContaining({
        kind: "raceBrMissing", key: "raceBr:w8", text: "2 rowers in the W8+ have no British Rowing number", fixLabel: "See who", rowerIds: ["eve", "fay"],
      }),
    ]);
    // Nothing before the migration, nothing for a race long gone, and no closing line far off.
    expect(raceNeedLines(data({ entries: null }), today)).toEqual([]);
    expect(raceNeedLines(data({ races: [race({ firstDay: "2026-12-01", lastDay: "2026-12-01" })] }), today)).toEqual([]);
    expect(raceNeedLines(data({ races: [race({ entriesCloseOn: "2027-02-01" })] }), today).map((l) => l.kind)).toEqual(["raceBrMissing"]);
    expect(raceNeedLines(data({ numbers: null }), today).map((l) => l.kind)).toEqual(["raceEntriesClosing"]);
  });
  it("aStampChangesWhenTheFactsDo", () => {
    const before = raceNeedLines(data(), today)[0].stamp;
    const after = raceNeedLines(data({ entries: new Map([["m8", { boatId: "m8", category: null, enteredAt: new Date() }], ["w8", { boatId: "w8", category: null, enteredAt: new Date() }]]) }), today)[0];
    expect(after.text).toBe("Entries close Fri 8 Jan · NM4+ not entered yet");
    expect(after.stamp).not.toBe(before);
  });
});

describe("travel", () => {
  const boats = [boat("w8", "W8+", ["cox", "ann", "eve"]), boat("m4", "M4+", ["ben", "cal"])];
  it("everyoneInACrewNeedsASeatUnlessTheyDrive", () => {
    const vehicles = [vehicle({ id: "car", driverId: "ann", seats: 3 }), vehicle({ id: "bus", kind: "minibus", driverId: "jo", seats: 2 })];
    const plan = travelPlan(vehicles, [{ vehicleId: "car", userId: "eve" }], boats, people);
    expect(plan.noSeat.map((p) => p.id)).toEqual(["ben", "cal", "cox"]);
    expect(plan.free.get("car")).toBe(1);
    expect(plan.free.get("bus")).toBe(1);
    expect(plan.totalFree).toBe(2);
    expect(plan.travelling).toBe(6);
    expect(crewIds(boats)).toHaveLength(5);
  });
  it("namesVehicles", () => {
    expect(vehicleTitle(vehicle({ driverId: "ann" }), people)).toBe("Ann’s car");
    expect(vehicleTitle(vehicle({ label: "Hire car" }), people)).toBe("Hire car");
    expect(vehicleTitle(vehicle({ kind: "trailer" }), people)).toBe("Trailer");
    expect(leavesText({ leavesAt: "06:15", leavesFrom: "Uni Village" })).toBe("Leaves Uni Village 06:15");
    expect(leavesText({ leavesAt: null, leavesFrom: null })).toBeNull();
  });
  it("canDriveListsCarsOfferedAndWhoIsDriving", () => {
    const list = canDrive(
      [{ userId: "ann", drives: "car", seats: 4 }, { userId: "ben", drives: "no", seats: null }],
      [vehicle({ id: "bus", kind: "minibus", driverId: "jo" }), vehicle({ id: "t", kind: "trailer", driverId: "cal" })], people,
    );
    expect(list.map((d) => [d.person.name, d.text, d.driving?.id ?? null])).toEqual([
      ["Ann Ash", "Car · 4 seats", null], ["Cal Cole", "Tow", "t"], ["Jo Kay", "Minibus", "bus"],
    ]);
  });
});
