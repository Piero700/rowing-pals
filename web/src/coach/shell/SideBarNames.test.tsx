import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import { CoachShell } from "./CoachShell";

let wide = true;
vi.mock("./useWide", () => ({ useWide: () => wide }));
vi.mock("../needs/NeedsYouContext", () => ({ NeedsYouProvider: ({ children }: { children: React.ReactNode }) => children, useNeedsYou: () => ({}) }));
vi.mock("../needs/NeedsYouPage", () => ({ NeedsYouPage: () => <h1>Needs you</h1> }));
vi.mock("../needs/v2/NeedsYouPageV2", () => ({ NeedsYouPageV2: () => <h1>Needs you</h1> }));

beforeEach(() => localStorage.clear());

function open() {
  render(<RouterProvider router={createMemoryRouter([{ path: "/*", element: <CoachShell name="Sam" clubName="Riverside BC" clubId="c-1" /> }], { initialEntries: ["/"] })} />);
}

it.each([[true, "old"], [false, "old"], [true, "new"], [false, "new"]] as const)("everySideBarButtonAndLinkHasAnAccessibleName (wide %s, %s)", (isWide, version) => {
  wide = isWide;
  localStorage.setItem("rp.coach.version", version);
  open();
  const nav = screen.getByRole("navigation", { name: "Coach" });
  const controls = [...nav.querySelectorAll("a, button")];
  expect(controls.length).toBeGreaterThan(8);
  for (const control of controls) expect(control).toHaveAccessibleName();
  // Icon-only (narrow) controls also carry a tooltip; wide ones show their text.
  for (const control of controls) {
    // The Colours segments always carry their tooltip ("App colours", "Warmer greys"): it says what A and B mean.
    if (control.classList.contains("coach-colours-seg")) expect(control.getAttribute("title")).toBeTruthy();
    else if (isWide) expect(control).not.toHaveAttribute("title");
    else expect(control.getAttribute("title")).toBeTruthy();
  }
});
