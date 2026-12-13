import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { vi } from "vitest";
import { CoachShell } from "./CoachShell";

let wide = true;
vi.mock("./useWide", () => ({ useWide: () => wide }));

function open() {
  render(
    <MemoryRouter>
      <CoachShell name="Sam" />
    </MemoryRouter>,
  );
}

test("sideBarOrder", () => {
  wide = true;
  open();
  const links = within(screen.getByRole("navigation", { name: "Coach" })).getAllByRole("link");
  expect(links.map((l) => l.textContent?.replace(/^./, ""))).toEqual([
    "Needs you", "Calendar", "Boats", "Workouts", "Rowers", "Compare", "Announcements", "Notepad", "Club", "Sam",
  ]);
});

test("narrowShowsIconsOnly", () => {
  wide = false;
  open();
  expect(screen.getByRole("link", { name: /Calendar/ })).toBeInTheDocument();
  expect(screen.getByText("Calendar")).toHaveClass("coach-visually-hidden");
  expect(screen.queryByText("Rowing Pals")).not.toBeInTheDocument();
});
