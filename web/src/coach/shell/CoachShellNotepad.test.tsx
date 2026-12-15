import { render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { expect, test, vi } from "vitest";
import { CoachShell } from "./CoachShell";

vi.mock("./useWide", () => ({ useWide: () => true }));
vi.mock("../needs/needsYouService", () => ({ loadNeedsWeek: () => new Promise(() => {}) }));
vi.mock("../workouts/WorkoutsPage", () => ({ WorkoutsPage: () => <p>The list</p> }));
vi.mock("../session/SessionPage", () => ({ SessionPage: () => null, ErgSessionPage: ({ workoutId }: { workoutId: string }) => <p>Session {workoutId}</p> }));

const Where = () => {
  const l = useLocation();
  return <p data-testid="where">{l.pathname + l.search}</p>;
};

// The Notepad and the Notebook went (decision 130): links people kept still open what they were for.
test.each([
  ["/notepad?workout=w-9", "/session/erg/w-9?tab=results"],
  ["/notepad", "/workouts"],
  ["/notepad/notebook", "/workouts"],
  ["/notepad/notebook/rower/ann", "/workouts?rower=ann"],
])("%s opens %s", (from, to) => {
  render(<MemoryRouter initialEntries={[from]}><Where /><CoachShell name="Sam" clubName="Riverside BC" clubId="c-1" /></MemoryRouter>);
  expect(screen.getByTestId("where")).toHaveTextContent(to);
});
