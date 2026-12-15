import { act, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { announce, Announcer } from "./announce";

it("theRegionIsThereBeforeItsWords", () => {
  render(<Announcer />);
  const region = screen.getByTestId("announcer");
  expect(region).toHaveAttribute("aria-live", "polite");
  expect(region).toHaveTextContent("");
  act(() => announce("Saved."));
  expect(region).toHaveTextContent("Saved.");
});
