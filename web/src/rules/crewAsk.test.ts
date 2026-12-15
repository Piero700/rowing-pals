import { describe, expect, it } from "vitest";
import { crewQuestion } from "./crewAsk";

const now = new Date(2026, 11, 15, 12);

describe("crewQuestion", () => {
  it("readsAsTheAlertDoes", () => {
    expect(crewQuestion("8+", new Date(2026, 11, 16, 6), now)).toBe("We want to send out an 8 tomorrow at 06:00. Are you available?");
    expect(crewQuestion("4+", new Date(2026, 11, 15, 18), now)).toBe("We want to send out a coxed 4 today at 18:00. Are you available?");
    expect(crewQuestion("1x", new Date(2026, 11, 19, 8), now)).toBe("We want to send out a single on Sat 19 Dec at 08:00. Are you available?");
  });
});
