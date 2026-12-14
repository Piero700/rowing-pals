import { beforeEach, expect, it, vi } from "vitest";
import { leave } from "./leave";

beforeEach(() => window.history.replaceState(null, ""));

it("goesBackAPageWhenThereIsOneOfOursBehind", () => {
  window.history.replaceState({ idx: 1 }, "");
  const navigate = vi.fn();
  leave(navigate);
  expect(navigate).toHaveBeenCalledWith(-1);
});

it.each([[{ idx: 0 }], [null], [{}]])("goesToTheClubPageReplacingThisOneWhenHistoryIs%j", (state) => {
  window.history.replaceState(state, "");
  const navigate = vi.fn();
  leave(navigate);
  expect(navigate).toHaveBeenCalledWith("/club", { replace: true });
});
