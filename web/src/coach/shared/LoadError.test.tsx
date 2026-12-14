import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { LoadError } from "./LoadError";

it("loadErrorSaysWhatFailedAndOffersTryAgain", () => {
  const retry = vi.fn();
  render(<LoadError what="the calendar" onRetry={retry} />);
  expect(screen.getByRole("alert")).toHaveTextContent("Couldn’t load the calendar.");
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(retry).toHaveBeenCalledTimes(1);
});

it("loadErrorAppendsTheReasonWhenGiven", () => {
  render(<LoadError what="your rowers" detail="offline" onRetry={() => {}} />);
  expect(screen.getByRole("alert")).toHaveTextContent("Couldn’t load your rowers. offline");
});
