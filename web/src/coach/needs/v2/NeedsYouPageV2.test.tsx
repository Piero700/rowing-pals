import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { NeedsYouProvider } from "../NeedsYouContext";
import { NeedsYouPageV2 } from "./NeedsYouPageV2";
import type { RosterData } from "../../predictions/rosterData";
import type { NeedsWeekData } from "../needsYouRules";
import { member, nextWeekFor, pastFour, mark, TODAY, weekData } from "../testData";
import type { SquadPredictions } from "../../predictions/computePredictions";
import type { PredictionRunner } from "../../predictions/usePredictions";

vi.mock("../../../lib/supabase", () => ({ getSupabase: () => ({}) }));
const loadNeedsWeek = vi.fn();
const loadNeedsProgress = vi.fn();
vi.mock("../needsYouService", () => ({
  loadNeedsWeek: (...a: unknown[]) => loadNeedsWeek(...a), loadNeedsProgress: (...a: unknown[]) => loadNeedsProgress(...a),
}));

const emptyRoster = (): RosterData => ({ profiles: [], squads: [], totals: [], sessions: [], twoKs: [], privateDetails: {}, declaredBests: [] });
const predictions: SquadPredictions = new Map();
const runner: PredictionRunner = () => Promise.resolve(predictions);

function club(): NeedsWeekData {
  const past = pastFour();
  const { nextWeek } = nextWeekFor(["ben"]);
  return weekData({ members: [member("ben", "Ben Carter"), member("amy", "Amy Moss", "F", "novice")], nextWeek, practices: past, marks: past.map((p) => mark(p, "amy", "absent")) });
}

function open() {
  loadNeedsWeek.mockResolvedValue(club());
  return render(
    <MemoryRouter initialEntries={["/"]}>
      <NeedsYouProvider clubId="c-1" now={TODAY} runner={runner}>
        <Routes><Route path="/" element={<NeedsYouPageV2 />} /></Routes>
      </NeedsYouProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  localStorage.clear();
  loadNeedsWeek.mockReset();
  loadNeedsProgress.mockReset();
  loadNeedsProgress.mockResolvedValue(emptyRoster());
});

describe("Needs you (new version)", () => {
  test("eachLineSaysWhenAndSince", async () => {
    open();
    await screen.findByText("Ben Carter");
    expect(screen.getByText("Tue 15 Dec 06:30 practice · since Mon")).toBeInTheDocument();
    expect(screen.getByText("since 16 Nov")).toBeInTheDocument(); // Amy: no session, only a since
  });

  test("theTickIsNamedByItsLabelAndDescribedByWhatItDoes", async () => {
    open();
    await screen.findByText("Ben Carter");
    const tip = "Hides this line on this browser until tomorrow; it doesn't fix it";
    const button = screen.getAllByRole("button", { name: "Hide until tomorrow" })[0];
    expect(button).toHaveAccessibleDescription(tip);
    expect(button).toHaveAttribute("title", tip);
    expect(button).not.toHaveAttribute("aria-label");
  });

  test("hidingStillGoesThroughDismissals", async () => {
    open();
    await screen.findByText("Ben Carter");
    fireEvent.click(screen.getAllByRole("button", { name: "Hide until tomorrow" })[0]);
    expect(screen.queryByText("Ben Carter")).not.toBeInTheDocument();
    expect(screen.getByText("Done today: 1")).toBeInTheDocument();
    expect(localStorage.getItem("rowingpals.coach.needsYouDone")).toContain("notAnswered:ben");
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(screen.getByText("Ben Carter")).toBeInTheDocument();
  });

  test("theFixStaysThePrimaryAction", async () => {
    open();
    await screen.findByText("Ben Carter");
    expect(screen.getByRole("link", { name: "Remind" })).toHaveClass("ny-fix");
  });
});
