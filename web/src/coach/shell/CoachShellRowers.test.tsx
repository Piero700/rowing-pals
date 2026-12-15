import { render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { vi } from "vitest";
import { CoachShell } from "./CoachShell";

vi.mock("./useWide", () => ({ useWide: () => true }));
vi.mock("../needs/needsYouService", () => ({ loadNeedsWeek: () => new Promise(() => {}) }));
vi.mock("../workouts/WorkoutsPage", () => ({ WorkoutsPage: () => <p>Sessions and results</p> }));
vi.mock("../rowers/v2/RowersPageV2", () => ({ RowersPageV2: ({ clubId, clubName }: { clubId: string; clubName: string }) => <p>Rowers page for {clubId} {clubName}</p> }));

test.each(["/rowers", "/rowers/ann"])("%s opens the Rowers page for the club", (path) => {
  render(
    <MemoryRouter initialEntries={[path]}>
      <CoachShell name="Sam" clubName="Riverside BC" clubId="c-1" />
    </MemoryRouter>,
  );
  expect(screen.getByText("Rowers page for c-1 Riverside BC")).toBeInTheDocument();
});

function Where() {
  const l = useLocation();
  return <p data-testid="where">{l.pathname + l.search}</p>;
}

// Compare is part of Rowers now; a saved address still gets there.
test.each([
  ["/compare", "/rowers"],
  ["/compare?with=ann", "/rowers?with=ann"],
  ["/compare?squad=s1", "/rowers?squad=s1"],
  ["/compare?with=ann&pieces=1", "/workouts?rower=ann"],
])("%s goes to %s", (from, to) => {
  render(
    <MemoryRouter initialEntries={[from]}>
      <Where />
      <CoachShell name="Sam" clubName="Riverside BC" clubId="c-1" />
    </MemoryRouter>,
  );
  expect(screen.getByTestId("where")).toHaveTextContent(to);
});
