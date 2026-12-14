import { render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { vi } from "vitest";
import { CoachShell } from "./CoachShell";

let wide = true;
vi.mock("./useWide", () => ({ useWide: () => wide }));

function open(path = "/", clubName: string | null = "Riverside BC") {
  render(<RouterProvider router={createMemoryRouter([{ path: "/*", element: <CoachShell name="Sam" clubName={clubName} /> }], { initialEntries: [path] })} />);
}

test("sideBarOrder", () => {
  wide = true;
  open();
  const links = within(screen.getByRole("navigation", { name: "Coach" })).getAllByRole("link");
  expect(links.map((l) => l.textContent)).toEqual([
    "Needs you", "Calendar", "Boats", "Workouts", "Rowers", "Compare", "Announcements", "Notepad", "Club", "SSam",
  ]);
});

test("narrowShowsIconsOnly", () => {
  wide = false;
  open();
  expect(screen.getByRole("link", { name: /Calendar/ })).toBeInTheDocument();
  expect(screen.getByText("Calendar")).toHaveClass("coach-visually-hidden");
  expect(screen.queryByText("Rowing Pals")).not.toBeInTheDocument();
});

const PAGES = [
  ["/", "Needs you"], ["/calendar", "Calendar"], ["/boats", "Boats"], ["/workouts", "Workouts"], ["/rowers", "Rowers"],
  ["/compare", "Compare"], ["/announcements", "Announcements"], ["/notepad", "Notepad"], ["/club", "Club"], ["/profile", "Profile"],
];

test.each(PAGES)("%s shows its page title", (path, title) => {
  wide = true;
  open(path);
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(title);
});

test("unknownPathRedirectsToNeedsYou", () => {
  wide = true;
  open("/nope");
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Needs you");
});

test("currentLinkHasAriaCurrent", () => {
  wide = true;
  open("/boats");
  const nav = within(screen.getByRole("navigation", { name: "Coach" }));
  expect(nav.getByRole("link", { name: "Boats" })).toHaveAttribute("aria-current", "page");
  expect(nav.getByRole("link", { name: "Calendar" })).not.toHaveAttribute("aria-current");
});

test("everyNavItemHasAnSvgIcon", () => {
  wide = false;
  open();
  const links = within(screen.getByRole("navigation", { name: "Coach" })).getAllByRole("link").slice(0, 9);
  for (const l of links) expect(l.querySelector("svg")).not.toBeNull();
});

test("brandShowsClubNameWhenKnown", () => {
  wide = true;
  open("/", "Riverside BC");
  expect(screen.getByText("Coach · Riverside BC")).toBeInTheDocument();
});

test("brandOmitsSubtitleWhenClubUnknown", () => {
  wide = true;
  open("/", null);
  expect(screen.getByText("Rowing Pals")).toBeInTheDocument();
  expect(screen.queryByText(/^Coach ·/)).not.toBeInTheDocument();
});

test.each([["Riverside BC", "c-1"], [null, null]])("profileOpensWithAndWithoutAClub (%s)", (clubName, clubId) => {
  wide = true;
  // Profile guards unsaved changes, which needs a data router.
  render(<RouterProvider router={createMemoryRouter([{ path: "/*", element: <CoachShell name="Sam" clubName={clubName} clubId={clubId} /> }], { initialEntries: ["/profile"] })} />);
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Profile");
  expect(screen.queryByRole("heading", { level: 1, name: "Needs you" })).toBeNull();
});
