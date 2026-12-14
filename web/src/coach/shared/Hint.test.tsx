import { render, screen } from "@testing-library/react";
import { beforeEach, expect, it } from "vitest";
import { Hint, RIGGING_HINT, BOAT_TYPE_HINT } from "./Hint";

beforeEach(() => localStorage.clear());

it("hintCopyIsExact", () => {
  expect(RIGGING_HINT).toBe("Rigging: how the boat is set up for each seat (stroke side or bow side).");
  expect(BOAT_TYPE_HINT).toBe("Boat type: how many rowers, whether it has a cox, and sculling or sweep.");
});

it("hintShowsAsAFormNoticeWhileVisibleAndHidesAfterSevenDays", () => {
  const { container, rerender } = render(<Hint text={RIGGING_HINT} now={new Date(2026, 11, 1)} />);
  expect(screen.getByText(RIGGING_HINT)).toHaveClass("form-notice");
  for (let n = 2; n <= 8; n++) rerender(<Hint text={RIGGING_HINT} now={new Date(2026, 11, n)} />);
  expect(container).toBeEmptyDOMElement();
});
