import { describe, expect, test } from "vitest";
import { at } from "../rules/testFixtures";
import { lineContext } from "./needsContext";
import type { NeedLine } from "./needsYouRules";

const MON = at(2026, 12, 14, 12);
const line = (o: Partial<NeedLine>): NeedLine => ({ kind: "notAnswered", text: "t", fix: "remind", key: "k", stamp: "s", name: "n", group: null, facts: [], ...o });

describe("lineContext", () => {
  test("aSessionLineSaysDayTimeAndKind", () => {
    expect(lineContext(line({ aboutDay: at(2026, 12, 15, 6, 30), aboutKind: "water" }), MON)).toEqual({ when: "Tue 15 Dec 06:30 outing", since: null });
    expect(lineContext(line({ aboutDay: at(2026, 12, 15, 6, 30), aboutKind: "practice" }), MON).when).toBe("Tue 15 Dec 06:30 session");
  });

  test("withoutAKindOnlyTheDayIsSaid", () => {
    expect(lineContext(line({ aboutDay: at(2026, 12, 15, 6, 30) }), MON).when).toBe("Tue 15 Dec");
  });

  test("sinceTodayIsToday", () => {
    expect(lineContext(line({ openSince: at(2026, 12, 14) }), MON)).toEqual({ when: null, since: "today" });
  });

  test("oneToSixDaysAgoIsTheWeekday", () => {
    expect(lineContext(line({ openSince: at(2026, 12, 13) }), MON).since).toBe("since Sun");
    expect(lineContext(line({ openSince: at(2026, 12, 8) }), MON).since).toBe("since Tue");
  });

  test("sevenDaysOrMoreIsTheDate", () => {
    expect(lineContext(line({ openSince: at(2026, 12, 7) }), MON).since).toBe("since 7 Dec");
    expect(lineContext(line({ openSince: at(2026, 11, 3) }), MON).since).toBe("since 3 Nov");
  });

  test("neverIsNoErgPostsEver", () => {
    expect(lineContext(line({ openSince: "never" }), MON).since).toBe("no erg posts ever");
  });

  test("aLineWithNeitherHasNothingToSay", () => {
    expect(lineContext(line({}), MON)).toEqual({ when: null, since: null });
  });
});
