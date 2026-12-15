import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { PBHistoryPage } from "./PBHistoryPage";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({}) }));
const testResults = vi.fn();
const clubTests = vi.fn();
const rowerName = vi.fn();
vi.mock("./rowersService", () => ({
  testResults: (...a: unknown[]) => testResults(...a),
  clubTests: (...a: unknown[]) => clubTests(...a),
  rowerName: (...a: unknown[]) => rowerName(...a),
}));

const entered = vi.fn();
vi.mock("./enteredTests", async (actual) => ({ ...(await actual<object>()), enteredTests: (...a: unknown[]) => entered(...a) }));

const NOW = new Date(2026, 9, 7, 14);
const row = (id: string, set_at: string, time_ms: number, distance_m = 2000) => ({ id, set_at, time_ms, distance_m });
const twoK = [row("a", "2026-01-10T09:00:00", 450_000), row("b", "2026-04-10T09:00:00", 460_000), row("c", "2026-06-10T09:00:00", 440_000), row("d", "2026-09-14T09:00:00", 425_200)];

function open(testKey = "2k") {
  return render(
    <MemoryRouter>
      <PBHistoryPage rowerId="ann" testKey={testKey} clubId="c-1" now={NOW} />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  testResults.mockReset().mockResolvedValue(twoK);
  entered.mockReset().mockResolvedValue([]);
  clubTests.mockReset().mockResolvedValue([]);
  rowerName.mockReset().mockResolvedValue("Ann Archer");
});

describe("PBHistoryPage", () => {
  test("readsTheRowersResultsAtThatTestWithNoFilterOfOurs", async () => {
    open();
    await screen.findByText("Current personal best");
    expect(testResults).toHaveBeenCalledWith(expect.anything(), "ann", "2k");
  });

  test("headerNameCurrentPBAndHowMuchFaster", async () => {
    open();
    expect(await screen.findByRole("heading", { name: "PB history · 2K" })).toBeInTheDocument();
    expect(screen.getByText("Ann Archer")).toBeInTheDocument();
    const current = screen.getByText("Current personal best").closest(".pb-current") as HTMLElement;
    expect(current).toHaveTextContent("7:05.2");
    expect(current).toHaveTextContent("14 Sep 2026");
    // 7:30.0 to 7:05.2 is 24.8 s.
    expect(current).toHaveTextContent("0:24.8 faster");
  });

  test("aTimedTestSaysFurtherAndHigherIsFurther", async () => {
    testResults.mockResolvedValue([row("a", "2026-01-10T09:00:00", 1_800_000, 7000), row("b", "2026-09-14T09:00:00", 1_800_000, 7500)]);
    open("30min");
    expect(await screen.findByRole("heading", { name: "PB history · 30 MIN" })).toBeInTheDocument();
    expect(screen.getByText("500 m further")).toBeInTheDocument();
    expect(screen.getByText("Higher is further")).toBeInTheDocument();
    expect(screen.getByText("Distance · metres")).toBeInTheDocument();
  });

  test("progressionChartLabelsAndFiveGridLines", async () => {
    open();
    expect(await screen.findByText("PB progression")).toBeInTheDocument();
    expect(screen.getByText("Lower is faster")).toBeInTheDocument();
    expect(screen.getByText("Time · min:sec")).toBeInTheDocument();
    expect(document.querySelectorAll(".pb-chart .rc-grid")).toHaveLength(5);
    expect(screen.getByText("Jan 26", { selector: "text" })).toBeInTheDocument();
    expect(screen.getByText("Sep 26", { selector: "text" })).toBeInTheDocument();
    // Only the results that were PBs: a, c and d.
    expect(screen.getAllByRole("button", { name: /^\d+ \w+ 2026, / })).toHaveLength(3);
  });

  test("theListIsNewestFirstWithTheCurrentOneMarked", async () => {
    open();
    await screen.findByText("Every result");
    const rows = within(document.querySelector(".pb-list") as HTMLElement).getAllByRole("button");
    expect(rows.map((r) => r.textContent)).toEqual([
      "14 Sep 2026Current PB7:05.2", "10 Jun 2026Personal best7:20.0", "10 Jan 2026Personal best7:30.0",
    ]);
    // The slower one is listed, with no PB mark and nothing to choose.
    expect(document.querySelector(".pb-row-slower")).toHaveTextContent("10 Apr 20267:40.0");
  });

  test("choosingAResultShowsItInThePanelAndPreviousNextAndTheSliderStepThroughThem", async () => {
    open();
    await screen.findByText("Every result");
    const panel = () => document.querySelector(".rc-effort-panel") as HTMLElement;
    expect(panel()).toHaveTextContent("Latest personal best");
    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    expect(panel()).toHaveTextContent("10 Jun 2026");
    expect(panel()).toHaveTextContent("Personal best7:20.0");
    expect(panel()).not.toHaveTextContent("Latest");
    fireEvent.change(screen.getByRole("slider", { name: "Result" }), { target: { value: "0" } });
    expect(panel()).toHaveTextContent("10 Jan 2026");
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
    fireEvent.click(within(document.querySelector(".pb-list") as HTMLElement).getByText("10 Jun 2026"));
    expect(panel()).toHaveTextContent("7:20.0");
  });

  test("aPeriodWithNoPBsSaysSoButTheCurrentPBStays", async () => {
    testResults.mockResolvedValue([row("a", "2025-01-10T09:00:00", 450_000), row("b", "2025-02-10T09:00:00", 440_000)]);
    open();
    await screen.findByText("Current personal best");
    fireEvent.click(screen.getByRole("radio", { name: "3 months" }));
    expect(screen.getByText("No personal bests in this period.")).toBeInTheDocument();
    expect(screen.getByText("Current personal best")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "All time" }));
    expect(screen.queryByText("No personal bests in this period.")).not.toBeInTheDocument();
  });

  test("allTimeIsTheDefaultPeriod", async () => {
    open();
    expect(await screen.findByRole("radio", { name: "All time" })).toHaveAttribute("aria-checked", "true");
  });

  test("aSlowerTypedTimeIsTheirCurrentLevelAndThePBStays", async () => {
    entered.mockResolvedValue([{ id: "e", userId: "ann", key: "2k", distanceM: 2000, timeMs: 430_000, setOn: "2026-10-01", createdAt: "2026-10-01T10:00:00Z", workoutId: "w" },
      { id: "x", userId: "ann", key: "5k", distanceM: 5000, timeMs: 1_100_000, setOn: "2026-10-02", createdAt: "2026-10-02T10:00:00Z", workoutId: null }]);
    open();
    expect((await screen.findByText("Current personal best")).closest(".pb-current")).toHaveTextContent("7:05.2");
    const first = document.querySelector(".pb-list li")!;
    expect(first).toHaveTextContent("1 Oct 2026Current level · Entered7:10.0");
    expect(first.querySelector("button")).toBeNull();
  });

  test("noResultsYet", async () => {
    testResults.mockResolvedValue([]);
    open();
    expect(await screen.findByText("No 2k results yet.")).toBeInTheDocument();
  });

  test("aFailedReadShowsWhyAndTryAgainReloads", async () => {
    testResults.mockRejectedValueOnce(new Error("offline"));
    open();
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t load this history. offline");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Current personal best")).toBeInTheDocument();
  });

  test("withoutTheNameThePageStillShows", async () => {
    rowerName.mockResolvedValue(null);
    open();
    expect(await screen.findByText("Current personal best")).toBeInTheDocument();
    expect(screen.queryByText("Ann Archer")).not.toBeInTheDocument();
  });

  test("backReturnsToTheRower", async () => {
    open();
    expect(await screen.findByRole("link", { name: "Back to rower" })).toHaveAttribute("href", "/rowers/ann");
  });
});
