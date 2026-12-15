import { describe, expect, it } from "vitest";
import { copiesFor, matching, mentionAt, mentions, toPeople, withMention } from "./mentions";

const jack = { id: "j", name: "Jack Smith" };
const sam = { id: "s", name: "Sam Lee" };

describe("copiesFor", () => {
  it("copiesTheParagraphThatMentionsTheRower", () => {
    expect(copiesFor("", "Windy.\n@Jack Smith late on the catch\nGood row", [jack])).toEqual([
      { rowerId: "j", name: "Jack Smith", text: "@Jack Smith late on the catch" },
    ]);
  });
  it("copiesOneParagraphToEveryoneInIt", () => {
    expect(copiesFor("", "@Jack Smith and @Sam Lee swapped sides", [jack, sam]).map((c) => c.rowerId)).toEqual(["j", "s"]);
  });
  it("neverCopiesTheSameParagraphTwice", () => {
    const saved = "@Jack Smith late on the catch";
    expect(copiesFor(saved, saved, [jack])).toEqual([]);
    expect(copiesFor(saved, `${saved}\n@Jack Smith better by the end`, [jack]).map((c) => c.text)).toEqual(["@Jack Smith better by the end"]);
  });
  it("aRewordedParagraphIsNotANewOne", () => {
    const saved = "@Jack Smith late on the catch today";
    expect(copiesFor(saved, "@Jack Smith very late on the catch today\n@Jack Smith sat out piece four", [jack]).map((c) => c.text))
      .toEqual(["@Jack Smith sat out piece four"]);
  });
  it("aMentionTakenOutBeforeSavingCopiesNothing", () => {
    expect(copiesFor("", "Good row", [jack])).toEqual([]);
  });
  it("aNameTypedButNotChosenCopiesNothing", () => {
    expect(copiesFor("", "@Jack Smith late", [])).toEqual([]);
  });
  it("aLongerNameIsSomeoneElse", () => {
    expect(mentions("@Jack Smithson late", "Jack Smith")).toBe(false);
    expect(mentions("@Jack Smithson and @Jack Smith.", "Jack Smith")).toBe(true);
  });
});

describe("typing @", () => {
  it("findsTheHalfTypedName", () => {
    expect(mentionAt("Today @ja", 9)).toEqual({ start: 6, query: "ja" });
    expect(mentionAt("@Jack Sm", 8)).toEqual({ start: 0, query: "Jack Sm" });
    expect(mentionAt("me@club", 7)).toBeNull();
    expect(mentionAt("@ja\nnext", 8)).toBeNull();
  });
  it("matchesAnyPartOfAName", () => {
    expect(matching("smi", [jack, sam])).toEqual([jack]);
    expect(matching("", [jack, sam])).toEqual([jack, sam]);
    // The space after a chosen name closes the list.
    expect(matching("Jack Smith ", [jack, sam])).toEqual([]);
  });
  it("putsTheNameIn", () => {
    expect(withMention("Today @ja was late", 6, 9, "Jack Smith")).toEqual({ text: "Today @Jack Smith was late", caret: 18 });
  });
});

describe("names that start the same, or are the same", () => {
  const jack = { id: "1", name: "Jack Smith" };
  const jones = { id: "2", name: "Jack Smith Jones" };
  it("theLongerNameWins", () => {
    expect(copiesFor("", "@Jack Smith Jones late\n@Jack Smith early", [jack, jones]).map((c) => [c.rowerId, c.text]))
      .toEqual([["1", "@Jack Smith early"], ["2", "@Jack Smith Jones late"]]);
  });
  it("twoWithOneNameAreToldApart", () => {
    const m = (id: string, name: string, group: string) => ({ id, name, group });
    expect(toPeople([m("1", "Jack Smith", "senior men"), m("2", "Jack Smith", "novice men"), m("3", "Jack Smith", "novice men"), m("4", "Jo Reed", "senior women")]).map((p) => p.name))
      .toEqual(["Jack Smith (senior men)", "Jack Smith (novice men) 1", "Jack Smith (novice men) 2", "Jo Reed"]);
  });
});
