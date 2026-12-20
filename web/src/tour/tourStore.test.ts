import { afterEach, describe, expect, it, vi } from "vitest";
import { clearReplay, hasSeen, markSeen, REPLAY_EVENT, replayAsked, requestReplay, seenKey } from "./tourStore";

afterEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

describe("tourStore", () => {
  it("remembersSeenPerSiteAndPerson", () => {
    expect(hasSeen("coach", "u1")).toBe(false);
    markSeen("coach", "u1");
    expect(hasSeen("coach", "u1")).toBe(true);
    expect(hasSeen("go", "u1")).toBe(false);
    expect(hasSeen("coach", "u2")).toBe(false);
    expect(localStorage.getItem(seenKey("coach", "u1"))).toBe("1");
  });

  it("aBrowserThatStoresNothingCountsAsSeen", () => {
    const spy = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("denied");
    });
    expect(hasSeen("go", "u1")).toBe(true);
    spy.mockRestore();
  });

  it("showTheTourAgainWaitsUntilCleared", () => {
    const heard = vi.fn();
    window.addEventListener(REPLAY_EVENT, heard);
    requestReplay("go");
    expect(heard).toHaveBeenCalledTimes(1);
    expect((heard.mock.calls[0][0] as CustomEvent).detail).toBe("go");
    expect(replayAsked("go")).toBe(true);
    expect(replayAsked("go")).toBe(true);
    expect(replayAsked("coach")).toBe(false);
    clearReplay("go");
    expect(replayAsked("go")).toBe(false);
    window.removeEventListener(REPLAY_EVENT, heard);
  });
});
