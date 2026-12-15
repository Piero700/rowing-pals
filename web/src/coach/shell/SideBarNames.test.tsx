import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import { CoachShell } from "./CoachShell";

let wide = true;
vi.mock("./useWide", () => ({ useWide: () => wide }));
vi.mock("../needs/NeedsYouContext", () => ({ NeedsYouProvider: ({ children }: { children: React.ReactNode }) => children, useNeedsDoing: () => ({ doing: null }) }));
vi.mock("../calendar/v2/WeekPage", () => ({ WeekPage: () => <h1>This week</h1> }));

beforeEach(() => localStorage.clear());

function open() {
  render(<RouterProvider router={createMemoryRouter([{ path: "/*", element: <CoachShell name="Sam" clubName="Riverside BC" clubId="c-1" /> }], { initialEntries: ["/"] })} />);
}

it.each([true, false])("everySideBarButtonAndLinkHasAnAccessibleName (wide %s)", (isWide) => {
  wide = isWide;
  open();
  const nav = screen.getByRole("navigation", { name: "Coach" });
  const controls = [...nav.querySelectorAll("a, button")];
  expect(controls.length).toBeGreaterThan(6);
  for (const control of controls) expect(control).toHaveAccessibleName();
  // Icon-only (narrow) controls also carry a tooltip; wide ones show their text.
  for (const control of controls) {
    if (isWide) expect(control).not.toHaveAttribute("title");
    else expect(control.getAttribute("title")).toBeTruthy();
  }
});
