import { fireEvent, render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { vi } from "vitest";
import { CoachShell } from "./CoachShell";

let wide = true;
vi.mock("./useWide", () => ({ useWide: () => wide }));

// Each page is its own tested screen: here each is a heading, to show the shell routes to it.
vi.mock("../needs/NeedsYouContext", () => ({ NeedsYouProvider: ({ children }: { children: React.ReactNode }) => children, useNeedsYou: () => ({}) }));
vi.mock("../needs/NeedsYouPage", () => ({ NeedsYouPage: () => <h1>Needs you</h1> }));
vi.mock("../needs/v2/NeedsYouPageV2", () => ({ NeedsYouPageV2: () => <h1>Needs you</h1> }));
vi.mock("../calendar/CalendarPage", () => ({ CalendarPage: () => <h1>Calendar</h1> }));
vi.mock("../boats/BoatsPage", () => ({ BoatsPage: () => <h1>Boats</h1> }));
vi.mock("../workouts/WorkoutsPage", () => ({ WorkoutsPage: () => <h1>Workouts</h1> }));
vi.mock("../rowers/RowersPage", () => ({ RowersPage: () => <h1>Rowers</h1> }));
vi.mock("../compare/ComparePage", () => ({ ComparePage: () => <h1>Compare</h1> }));
vi.mock("../announcements/AnnouncementsPage", () => ({ AnnouncementsPage: () => <h1>Announcements</h1> }));
vi.mock("../notepad/NotebookPage", () => ({ NotebookPage: () => <h1>Notepad</h1> }));
vi.mock("../club/ClubPage", () => ({ ClubPage: () => <h1>Club</h1> }));

function open(path = "/", clubName: string | null = "Riverside BC") {
  render(<RouterProvider router={createMemoryRouter([{ path: "/*", element: <CoachShell name="Sam" clubName={clubName} clubId="c-1" /> }], { initialEntries: [path] })} />);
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

test("coloursSwitchOnlyInNewVersion", () => {
  wide = true;
  window.history.replaceState(null, "", "/?version=old");
  const { unmount } = render(<RouterProvider router={createMemoryRouter([{ path: "/*", element: <CoachShell name="Sam" clubName="Riverside BC" clubId="c-1" /> }], { initialEntries: ["/"] })} />);
  expect(screen.queryByRole("radiogroup", { name: "Colours" })).not.toBeInTheDocument();
  unmount();
  window.history.replaceState(null, "", "/?version=new");
  open();
  const group = screen.getByRole("radiogroup", { name: "Colours" });
  expect(within(group).getByRole("radio", { name: "A" })).toBeChecked();
  expect(within(group).getByRole("radio", { name: "B" })).not.toBeChecked();
  window.history.replaceState(null, "", "/");
});

test("coloursSwitchSetsDataAttribute", () => {
  wide = true;
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, "", "/?version=old");
  const { container, unmount } = render(<RouterProvider router={createMemoryRouter([{ path: "/*", element: <CoachShell name="Sam" clubName="Riverside BC" clubId="c-1" /> }], { initialEntries: ["/"] })} />);
  expect(container.querySelector(".coach-shell")).not.toHaveAttribute("data-colours");
  unmount();
  window.history.replaceState(null, "", "/?version=new");
  sessionStorage.clear();
  const view = render(<RouterProvider router={createMemoryRouter([{ path: "/*", element: <CoachShell name="Sam" clubName="Riverside BC" clubId="c-1" /> }], { initialEntries: ["/"] })} />);
  fireEvent.click(screen.getByRole("radio", { name: "B" }));
  expect(view.container.querySelector(".coach-shell")).toHaveAttribute("data-colours", "b");
  expect(screen.getByRole("radio", { name: "B" })).toBeChecked();
  window.history.replaceState(null, "", "/");
  localStorage.clear();
  sessionStorage.clear();
});
