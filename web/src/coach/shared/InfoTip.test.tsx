import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, it } from "vitest";
import { InfoTip, RIGGING_HINT } from "./InfoTip";

beforeEach(() => localStorage.clear());
const tip = () => screen.getByRole("button", { name: "About rigging" });

it("opensByItselfForTheFirstWeekAndStaysAsAButtonAfterIt", () => {
  const { unmount } = render(<InfoTip about="rigging" text={RIGGING_HINT} now={new Date(2026, 11, 1)} />);
  expect(screen.getByText(RIGGING_HINT)).toBeVisible();
  unmount();
  for (let n = 2; n <= 7; n++) render(<InfoTip about="rigging" text={RIGGING_HINT} now={new Date(2026, 11, n)} />).unmount();
  render(<InfoTip about="rigging" text={RIGGING_HINT} now={new Date(2026, 11, 8)} />);
  expect(screen.getByText(RIGGING_HINT)).not.toBeVisible();
  fireEvent.click(tip());
  expect(tip()).toHaveAttribute("aria-expanded", "true");
  expect(screen.getByText(RIGGING_HINT)).toBeVisible();
});
