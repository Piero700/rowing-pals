import { render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { beforeEach, expect, test, vi } from "vitest";
import { CoachShell } from "./CoachShell";

vi.mock("./useWide", () => ({ useWide: () => true }));
vi.mock("../needs/NeedsYouContext", () => ({ NeedsYouProvider: ({ children }: { children: React.ReactNode }) => children, useNeedsYou: () => ({}) }));
vi.mock("../needs/NeedsYouPage", () => ({ NeedsYouPage: () => <h1>Needs you</h1> }));
vi.mock("../needs/v2/NeedsYouPageV2", () => ({ NeedsYouPageV2: () => <h1>Needs you (new)</h1> }));
vi.mock("../overview/ClubOverviewPage", () => ({ ClubOverviewPage: () => <h1>Club overview</h1> }));

function open(path: string) {
  render(<RouterProvider router={createMemoryRouter([{ path: "/*", element: <CoachShell name="Sam" clubName="Riverside BC" clubId="c-1" /> }], { initialEntries: [path] })} />);
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

test("theNewVersionHasClubOverviewUnderNeedsYouAndItsRoute", () => {
  localStorage.setItem("rp.coach.version", "new");
  open("/club-overview");
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Club overview");
  const names = within(screen.getByRole("navigation", { name: "Coach" })).getAllByRole("link").map((l) => l.textContent);
  expect(names.slice(0, 3)).toEqual(["Needs you", "Club overview", "Calendar"]);
});

test("theOldVersionHasNeitherTheRouteNorTheSideBarItem", () => {
  open("/club-overview");
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Needs you"); // redirected home
  expect(within(screen.getByRole("navigation", { name: "Coach" })).queryByRole("link", { name: "Club overview" })).not.toBeInTheDocument();
});
