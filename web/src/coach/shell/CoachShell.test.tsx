import { render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { vi } from "vitest";
import { CoachShell } from "./CoachShell";

let wide = true;
vi.mock("./useWide", () => ({ useWide: () => wide }));

// Each page is its own tested screen: here each is a heading, to show the shell routes to it.
vi.mock("../needs/NeedsYouContext", () => ({ NeedsYouProvider: ({ children }: { children: React.ReactNode }) => children, useNeedsDoing: () => ({ doing: null }) }));
vi.mock("../calendar/v2/WeekPage", () => ({ WeekPage: () => <h1>This week</h1> }));
vi.mock("../boats/BoatsPage", () => ({ BoatsPage: () => <h1>Boats</h1> }));
vi.mock("../workouts/WorkoutsPage", () => ({ WorkoutsPage: () => <h1>Sessions &amp; results</h1> }));
vi.mock("../rowers/v2/RowersPageV2", () => ({ RowersPageV2: () => <h1>Rowers</h1> }));
vi.mock("../compare/ComparePage", () => ({ ComparePage: () => <h1>Compare</h1> }));
vi.mock("../announcements/AnnouncementsPage", () => ({ AnnouncementsPage: () => <h1>Announcements</h1> }));
vi.mock("../notepad/NotebookPage", () => ({ NotebookPage: () => <h1>Notepad</h1> }));
vi.mock("../club/v2/ClubPageV2", () => ({ ClubPageV2: () => <h1>Club</h1> }));

function open(path = "/", clubName: string | null = "Riverside BC") {
  render(<RouterProvider router={createMemoryRouter([{ path: "/*", element: <CoachShell name="Sam" clubName={clubName} clubId="c-1" /> }], { initialEntries: [path] })} />);
}

test("sideBarOrder", () => {
  wide = true;
  open();
  const links = within(screen.getByRole("navigation", { name: "Coach" })).getAllByRole("link");
  expect(links.map((l) => l.textContent)).toEqual([
    "This week", "Rowers", "Boats", "Sessions & results", "Announcements", "Club", "SSam",
  ]);
});

test("narrowShowsIconsOnly", () => {
  wide = false;
  open();
  expect(screen.getByRole("link", { name: /Rowers/ })).toBeInTheDocument();
  expect(screen.getByText("Rowers")).toHaveClass("coach-visually-hidden");
  expect(screen.queryByText("Rowing Pals")).not.toBeInTheDocument();
});

const PAGES = [
  ["/", "This week"], ["/calendar", "This week"], ["/club-overview", "This week"], ["/boats", "Boats"], ["/workouts", "Sessions & results"], ["/rowers", "Rowers"],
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
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("This week");
});

test("currentLinkHasAriaCurrent", () => {
  wide = true;
  open("/boats");
  const nav = within(screen.getByRole("navigation", { name: "Coach" }));
  expect(nav.getByRole("link", { name: "Boats" })).toHaveAttribute("aria-current", "page");
  expect(nav.getByRole("link", { name: "This week" })).not.toHaveAttribute("aria-current");
});

test.each([["/compare", "Rowers"], ["/calendar/2026-12-04", "This week"], ["/notepad", "Sessions & results"]])("%s lights %s in the side bar", (path, name) => {
  wide = true;
  open(path);
  const lit = within(screen.getByRole("navigation", { name: "Coach" })).getAllByRole("link").filter((l) => l.getAttribute("aria-current") === "page");
  expect(lit.map((l) => l.textContent)).toEqual([name]);
});

test("everyNavItemHasAnSvgIcon", () => {
  wide = false;
  open();
  const links = within(screen.getByRole("navigation", { name: "Coach" })).getAllByRole("link").slice(0, 6);
  for (const l of links) expect(l.querySelector("svg")).not.toBeNull();
});

test("sideBarIsNamedAfterTheClub", () => {
  wide = true;
  open("/", "Riverside BC");
  expect(screen.getByText("Riverside BC")).toBeInTheDocument();
});

test("sideBarSaysRowingPalsWithoutAClub", () => {
  wide = true;
  open("/", null);
  expect(screen.getByText("Rowing Pals")).toBeInTheDocument();
});

test.each([["Riverside BC", "c-1"], [null, null]])("profileOpensWithAndWithoutAClub (%s)", (clubName, clubId) => {
  wide = true;
  // Profile guards unsaved changes, which needs a data router.
  render(<RouterProvider router={createMemoryRouter([{ path: "/*", element: <CoachShell name="Sam" clubName={clubName} clubId={clubId} /> }], { initialEntries: ["/profile"] })} />);
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Profile");
  expect(screen.queryByRole("heading", { level: 1, name: "This week" })).toBeNull();
});

test("oneLookInTheCoolGreysWithNoSwitches", () => {
  wide = true;
  // Choices an earlier visit stored, or an old link, change nothing (decision 128).
  localStorage.setItem("rp.coach.version", "old");
  localStorage.setItem("rp.coach.colours", "b");
  open("/?version=old&colours=b");
  expect(document.querySelector(".coach-shell")).toHaveClass("coach-v2");
  expect(document.querySelector(".coach-shell")).not.toHaveAttribute("data-colours");
  expect(screen.queryByRole("switch")).toBeNull();
  expect(screen.queryByRole("radiogroup", { name: "Colours" })).toBeNull();
  localStorage.clear();
});
