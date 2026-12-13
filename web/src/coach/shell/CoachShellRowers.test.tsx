import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { vi } from "vitest";
import { CoachShell } from "./CoachShell";

vi.mock("./useWide", () => ({ useWide: () => true }));
vi.mock("../needs/needsYouService", () => ({ loadNeedsWeek: () => new Promise(() => {}) }));
vi.mock("../rowers/RowersPage", () => ({ RowersPage: ({ clubId, clubName }: { clubId: string; clubName: string }) => <p>Rowers page for {clubId} {clubName}</p> }));

test.each(["/rowers", "/rowers/ann"])("%s opens the Rowers page for the club", (path) => {
  render(
    <MemoryRouter initialEntries={[path]}>
      <CoachShell name="Sam" clubName="Riverside BC" clubId="c-1" />
    </MemoryRouter>,
  );
  expect(screen.getByText("Rowers page for c-1 Riverside BC")).toBeInTheDocument();
});
