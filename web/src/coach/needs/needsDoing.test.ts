import { describe, expect, test } from "vitest";
import { at } from "../rules/testFixtures";
import { isTicked, needsDoing, type NeedsDoingInput } from "./needsDoing";
import type { NeedKind, NeedLine } from "./needsYouRules";

const NEXT = { from: at(2026, 12, 14), name: "next week" };
const line = (kind: NeedKind, id: string, o: Partial<NeedLine> = {}): NeedLine => ({
  kind, rowerId: id, key: `${kind}:${id}`, stamp: "0 of 2", text: "t", fix: "remind", name: id, group: null, facts: [],
  ...(kind === "notAnswered" ? { week: NEXT } : {}), ...o,
});
const run = (lines: NeedLine[], o: Partial<NeedsDoingInput> = {}) =>
  needsDoing({ lines, view: null, pickedSquad: false, squadsOf: () => [], followUps: new Map(), done: new Map(), myId: "me", ...o });
const to = (coachId: string) => ({ coachId, assignedAt: at(2026, 12, 10) });

describe("needsDoing", () => {
  test("linesAboutOneThingAreOneGroupInOrder", () => {
    const { open } = run([
      line("noErgPosts", "z"), line("notAnswered", "a"), line("notAnswered", "b"), line("notAnswered", "a", { key: "other", week: { from: at(2026, 12, 7), name: "this week" } }),
      line("registerNotTaken", "r", { rowerId: undefined }),
    ]);
    expect(open.map((g) => [g.kind, g.lines.length])).toEqual([["registerNotTaken", 1], ["notAnswered", 2], ["notAnswered", 1], ["noErgPosts", 1]]);
    expect(open[1].text).toBe("2 rowers haven’t answered for next week");
  });

  test("boatsAreGroupedByOuting", () => {
    const boat = (id: string, sessionId: string) => line("boatUnfinished", id, { rowerId: undefined, sessionId, sessionTitle: "Water" });
    const { open } = run([boat("1", "s1"), boat("2", "s1"), boat("3", "s2")]);
    expect(open.map((g) => g.lines.length)).toEqual([2, 1]);
    expect(open[0].text).toBe("Water: 2 boats to finish");
  });

  test("assignedLinesLeaveTheirGroupAndMineComeFirst", () => {
    const { open } = run([line("registerNotTaken", "r"), line("notAnswered", "a"), line("notAnswered", "b"), line("notAnswered", "c")], {
      followUps: new Map([["notAnswered:b", to("me")], ["notAnswered:c", to("sam")]]),
    });
    expect(open.map((g) => [g.kind, g.assignment?.coachId ?? null])).toEqual([["notAnswered", "me"], ["registerNotTaken", null], ["notAnswered", null], ["notAnswered", "sam"]]);
  });

  test("aTickHoldsUntilTheLineChanges", () => {
    const done = new Map([["notAnswered:a", { facts: "0 of 2", doneBy: "sam" }]]);
    const same = run([line("notAnswered", "a"), line("notAnswered", "b")], { done });
    expect(same.open.map((g) => g.lines.map((l) => l.name))).toEqual([["b"]]);
    expect(same.done.map((g) => g.lines.map((l) => l.name))).toEqual([["a"]]);
    const changed = line("notAnswered", "a", { stamp: "1 of 2" });
    expect(isTicked(changed, done)).toBe(false);
    expect(run([changed], { done })).toMatchObject({ open: [{ lines: [changed] }], done: [] });
  });

  test("aLineAssignedToMeStaysUnlessIPickedASquad", () => {
    const input = { view: new Set(["s1"]), squadsOf: (id: string) => (id === "a" ? ["s1"] : ["s2"]), followUps: new Map([["notAnswered:b", to("me")]]) };
    const lines = [line("notAnswered", "a"), line("notAnswered", "b"), line("notAnswered", "c")];
    expect(run(lines, input).open.flatMap((g) => g.lines.map((l) => l.name))).toEqual(["b", "a"]);
    expect(run(lines, { ...input, pickedSquad: true }).open.flatMap((g) => g.lines.map((l) => l.name))).toEqual(["a"]);
  });
});
