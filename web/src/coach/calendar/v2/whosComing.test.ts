import { describe, expect, it } from "vitest";
import type { ClubMember, PracticeResponse } from "../../rules/calendarTypes";
import { whosComing } from "./whosComing";

const member = (id: string, name: string, o: Partial<ClubMember> = {}): ClubMember => ({
  id, displayName: name, side: null, gender: "M", category: "senior", ...o,
});
const answer = (userId: string, a: PracticeResponse["answer"], reason: string | null = null): PracticeResponse => ({
  practiceId: "p", userId, answer: a, reason, checkedInAt: null,
});

describe("whosComing", () => {
  it("ordersGoingThenNoAnswerThenCantThenByName", () => {
    const members = [member("a", "Zed"), member("b", "Amy"), member("c", "Bo"), member("d", "Cy")];
    const out = whosComing(new Set(["a", "b", "c", "d"]), [answer("a", "going"), answer("b", "cant"), answer("d", "going")], members);
    expect(out.seniorMen.map((r) => [r.name, r.mark])).toEqual([["Cy", "going"], ["Zed", "going"], ["Bo", "none"], ["Amy", "cant"]]);
  });

  it("groupsByGenderAndCategoryAndPutsACoxInTheirGroup", () => {
    const members = [
      member("a", "A"), member("b", "B", { gender: "F" }), member("c", "C", { category: "novice" }),
      member("d", "D", { gender: "F", category: "novice" }), member("e", "E", { side: "cox" }),
    ];
    const out = whosComing(new Set(["a", "b", "c", "d", "e"]), [], members);
    expect(out.seniorWomen.map((r) => r.name)).toEqual(["B"]);
    expect(out.noviceMen.map((r) => r.name)).toEqual(["C"]);
    expect(out.noviceWomen.map((r) => r.name)).toEqual(["D"]);
    expect(out.seniorMen.find((r) => r.name === "E")?.cox).toBe(true);
    expect(out.seniorMen.find((r) => r.name === "A")?.cox).toBe(false);
  });

  it("aRowerWithNoGenderIsNotSetNeverDropped", () => {
    const out = whosComing(new Set(["a"]), [], [member("a", "A", { gender: null })]);
    expect(out.notSet.map((r) => r.name)).toEqual(["A"]);
  });

  it("carriesTheReasonAndLeavesOutMembersOutsideTheAudience", () => {
    const members = [member("a", "A"), member("b", "B")];
    const out = whosComing(new Set(["a"]), [answer("a", "cant", "exam"), answer("b", "going")], members);
    expect(out.seniorMen).toEqual([{ id: "a", name: "A", mark: "cant", reason: "exam", cox: false }]);
  });

  it("anEmptyAudienceGivesEveryGroupNoRows", () => {
    const out = whosComing(new Set(), [answer("a", "going")], [member("a", "A")]);
    expect(Object.values(out).every((rows) => rows.length === 0)).toBe(true);
    expect(Object.keys(out).sort()).toEqual(["notSet", "noviceMen", "noviceWomen", "seniorMen", "seniorWomen"]);
  });

  it("anInvitedIdWithNoMemberRecordIsAnUnknownRowerUnderNotSet", () => {
    const out = whosComing(new Set(["a", "ghost"]), [{ practiceId: "p", userId: "ghost", answer: "going", reason: null, checkedInAt: null }], [member("a", "A")]);
    expect(out.notSet).toEqual([{ id: "ghost", name: "Unknown rower", mark: "going", reason: null, cox: false }]);
    expect(out.seniorMen.map((r) => r.name)).toEqual(["A"]);
  });
});
