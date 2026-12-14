import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useNow } from "./useNow";

describe("useNow", () => {
  beforeEach(() => vi.useFakeTimers({ now: new Date(2026, 11, 14, 12, 0) }));
  afterEach(() => vi.useRealTimers());

  it("ticksEveryMinuteAndStopsWhenUnmounted", () => {
    const { result, unmount } = renderHook(() => useNow());
    expect(result.current).toEqual(new Date(2026, 11, 14, 12, 0));
    act(() => { vi.advanceTimersByTime(60_000); });
    expect(result.current).toEqual(new Date(2026, 11, 14, 12, 1));
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("refreshesWhenTheWindowIsFocusedAgain", () => {
    const { result } = renderHook(() => useNow());
    vi.setSystemTime(new Date(2026, 11, 14, 15, 0));
    act(() => { window.dispatchEvent(new Event("focus")); });
    expect(result.current).toEqual(new Date(2026, 11, 14, 15, 0));
  });

  it("aFixedClockNeverMoves", () => {
    const fixed = new Date(2026, 11, 1);
    const { result } = renderHook(() => useNow(fixed));
    act(() => { vi.advanceTimersByTime(180_000); });
    expect(result.current).toBe(fixed);
    expect(vi.getTimerCount()).toBe(0);
  });
});
