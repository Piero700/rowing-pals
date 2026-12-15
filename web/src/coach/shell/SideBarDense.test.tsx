import { fireEvent, render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import { CoachShell } from "./CoachShell";

let wide = true;
vi.mock("./useWide", () => ({ useWide: () => wide }));
vi.mock("../needs/NeedsYouContext", () => ({ NeedsYouProvider: ({ children }: { children: React.ReactNode }) => children, useNeedsYou: () => ({}) }));
vi.mock("../needs/v2/NeedsYouPageV2", () => ({ NeedsYouPageV2: () => <h1>Needs you</h1> }));
vi.mock("../calendar/v2/CalendarPageV2", () => ({ CalendarPageV2: () => <h1>Calendar</h1> }));

beforeEach(() => localStorage.clear());

function open() {
  render(<RouterProvider router={createMemoryRouter([{ path: "/*", element: <CoachShell name="Sam" clubName="Riverside BC" clubId="c-1" /> }], { initialEntries: ["/"] })} />);
  return screen.getByRole("navigation", { name: "Coach" });
}

it("narrowSideBarOpensAndCloses", () => {
  wide = false;
  const nav = open();
  const toggle = within(nav).getByRole("button", { name: "Open menu" });
  expect(toggle).toHaveAttribute("aria-expanded", "false");
  expect(within(nav).getByText("Calendar")).toHaveClass("coach-visually-hidden");

  fireEvent.click(toggle);
  expect(toggle).toHaveAttribute("aria-expanded", "true");
  expect(within(nav).getByText("Calendar")).not.toHaveClass("coach-visually-hidden");

  fireEvent.click(within(nav).getByRole("link", { name: /Calendar/ }));
  expect(toggle).toHaveAttribute("aria-expanded", "false");
  expect(within(nav).getByText("Calendar")).toHaveClass("coach-visually-hidden");

  fireEvent.click(toggle);
  expect(toggle).toHaveAttribute("aria-expanded", "true");
  fireEvent.keyDown(document, { key: "Escape" });
  expect(toggle).toHaveAttribute("aria-expanded", "false");

  // Clicking the content beside the open menu closes it too, so the page stays reachable.
  fireEvent.click(toggle);
  fireEvent.click(document.querySelector(".coach-sidebar-scrim") as Element);
  expect(toggle).toHaveAttribute("aria-expanded", "false");
});

it("wideSideBarShowsClubNameAndGroup", () => {
  wide = true;
  const nav = open();
  expect(within(nav).getByText("Riverside BC")).toBeInTheDocument();
  expect(within(nav).queryByRole("button", { name: "Open menu" })).toBeNull();
  const group = nav.querySelector(".coach-nav-group") as HTMLElement;
  expect(group).toHaveTextContent("Club");
  const next = group.nextElementSibling as HTMLElement;
  expect(next).toHaveTextContent("Announcements");
});

it("narrowMenuOpenShowsClubNameAndGroup", () => {
  wide = false;
  const nav = open();
  expect(within(nav).queryByText("Riverside BC")).toBeNull();
  fireEvent.click(within(nav).getByRole("button", { name: "Open menu" }));
  expect(within(nav).getByText("Riverside BC")).toBeInTheDocument();
  const group = nav.querySelector(".coach-nav-group") as HTMLElement;
  expect(group).toHaveTextContent("Club");
  expect(nav.querySelector(".coach-nav-sep")).toBeNull();
});

it("escapeReturnsFocusToMenuToggle", () => {
  wide = false;
  const nav = open();
  const toggle = within(nav).getByRole("button", { name: "Open menu" });
  fireEvent.click(toggle);
  const link = within(nav).getByRole("link", { name: /Calendar/ });
  link.focus();
  expect(document.activeElement).toBe(link);
  fireEvent.keyDown(link, { key: "Escape" });
  expect(toggle).toHaveAttribute("aria-expanded", "false");
  expect(document.activeElement).toBe(toggle);
});

it("escapeHandledElsewhereLeavesMenuOpen", () => {
  wide = false;
  const nav = open();
  const toggle = within(nav).getByRole("button", { name: "Open menu" });
  fireEvent.click(toggle);
  // A chip menu (or any other control) that closes itself on Escape marks the key as handled.
  const chipMenu = document.createElement("div");
  chipMenu.addEventListener("keydown", (e) => e.preventDefault());
  document.body.appendChild(chipMenu);
  fireEvent.keyDown(chipMenu, { key: "Escape" });
  chipMenu.remove();
  expect(toggle).toHaveAttribute("aria-expanded", "true");
});
