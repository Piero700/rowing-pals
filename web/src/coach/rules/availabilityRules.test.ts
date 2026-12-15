import { describe, expect, it } from "vitest";
import type { ClubMember, Practice, PracticeAnswer, PracticeResponse, RowerCategory, RowerGender, RowingSide } from "./calendarTypes";
import { availableGroups, weekGroups } from "./availabilityRules";
import { plus, practice as makePractice, uuid } from "./testFixtures";

// Who's available by group (decision 123): the week grid and the Available-only list.
const start = new Date(1_797_000_000 * 1000);
const practice = (hours: number): Practice => makePractice(plus(start, hours * 60), { minutes: 90 });

const member = (name: string, gender: RowerGender | null, category: RowerCategory, side: RowingSide | null = "bow"): ClubMember =>
  ({ id: uuid(), displayName: name, side, gender, category });

const answer = (p: Practice, m: ClubMember, a: PracticeAnswer | null): PracticeResponse =>
  ({ practiceId: p.id, userId: m.id, answer: a, reason: null, checkedInAt: null });

// Three practices; Tom and Ben senior men, Alice senior woman, Leo novice man.
const p = [practice(0), practice(10), practice(30)];
const tom = member("Tom Ashworth", "M", "senior");
const ben = member("Ben Carter", "M", "senior");
const alice = member("Alice Whitfield", "F", "senior", "stroke");
const kate = member("Kate Simmons", "F", "senior", "cox");
const leo = member("Leo Park", "M", "novice");

const everyoneEverywhere = (members: ClubMember[]) =>
  new Map(p.map((x) => [x.id, new Set(members.map((m) => m.id))]));

const responses = (list: PracticeResponse[]) => {
  const map = new Map<string, PracticeResponse[]>();
  for (const r of list) map.set(r.practiceId, [...(map.get(r.practiceId) ?? []), r]);
  return map;
};

describe("availability rules", () => {
  it("groupsInOrderWithRows", () => {
    const members = [leo, alice, tom];
    const groups = weekGroups(members, p, everyoneEverywhere(members), new Map());
    expect(groups.map((g) => g.group)).toEqual(["seniorMen", "seniorWomen", "noviceMen"]);
    expect(groups.every((g) => g.rows.every((r) => r.cells.length === 3))).toBe(true);
  });

  it("cellsFromAnswers", () => {
    const members = [tom];
    const groups = weekGroups(members, p, everyoneEverywhere(members),
      responses([answer(p[0], tom, "going"), answer(p[1], tom, "cant")]));
    expect(groups[0].rows[0].cells).toEqual(["available", "cant", "noAnswer"]);
  });

  it("notInvitedCellIsEmpty", () => {
    const audiences = everyoneEverywhere([tom, ben]);
    audiences.set(p[1].id, new Set([tom.id]));
    const groups = weekGroups([tom, ben], p, audiences,
      responses([answer(p[1], tom, "going"), answer(p[1], ben, "going")]));
    const benRow = groups[0].rows.find((r) => r.member.id === ben.id);
    expect(benRow?.cells[1]).toBe("notInvited");
    expect(groups[0].canCome[1]).toBe(1);
  });

  it("canComeCountsAvailablePerPractice", () => {
    const members = [tom, ben];
    const groups = weekGroups(members, p, everyoneEverywhere(members),
      responses([answer(p[0], tom, "going"), answer(p[0], ben, "going"),
        answer(p[2], ben, "going"), answer(p[1], tom, "cant")]));
    expect(groups[0].canCome).toEqual([2, 0, 1]);
  });

  it("memberInNoAudienceHasNoRow", () => {
    const groups = weekGroups([tom, ben], p, everyoneEverywhere([tom]), new Map());
    expect(groups[0].rows.map((r) => r.member.id)).toEqual([tom.id]);
  });

  it("groupWithNoRowsOmitted", () => {
    const groups = weekGroups([tom, leo], p, everyoneEverywhere([tom]), new Map());
    expect(groups.map((g) => g.group)).toEqual(["seniorMen"]);
  });

  it("noPracticesNoGroups", () => {
    expect(weekGroups([tom], [], new Map(), new Map())).toEqual([]);
  });

  it("answerOutsideAudienceIgnored", () => {
    const audiences = everyoneEverywhere([tom]);
    const list = responses([answer(p[0], ben, "going")]);
    const groups = weekGroups([tom, ben], p, audiences, list);
    expect(groups[0].canCome[0]).toBe(0);
    const available = availableGroups(p[0], [tom, ben], new Set([tom.id]), list.get(p[0].id) ?? []);
    expect(available).toEqual([]);
  });

  it("availableOnlyByGroup", () => {
    const members = [tom, ben, alice, leo];
    const list = [answer(p[0], tom, "going"), answer(p[0], ben, "cant"), answer(p[0], alice, "going")];
    const groups = availableGroups(p[0], members, new Set(members.map((m) => m.id)), list);
    expect(groups.map((g) => g.group)).toEqual(["seniorMen", "seniorWomen"]);
    expect(groups[0].people.map((x) => x.member.id)).toEqual([tom.id]);
    expect(groups[0].size).toBe(2);
  });

  it("coxHasNoSideDetail", () => {
    const members = [alice, kate];
    const list = [answer(p[0], alice, "going"), answer(p[0], kate, "going")];
    const groups = availableGroups(p[0], members, new Set(members.map((m) => m.id)), list);
    expect(groups[0].people.map((x) => x.detail)).toEqual(["Stroke side", null]);
    const noted = availableGroups(p[0], members, new Set([alice.id]), [{ ...list[0], reason: "First hour" }]);
    expect(noted[0].people[0].note).toBe("First hour");
  });
});
