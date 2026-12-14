import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, MemoryRouter, Route, RouterProvider, Routes, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, test, vi } from "vitest";
import type { SquadPredictions } from "../predictions/computePredictions";
import type { RosterData } from "../predictions/rosterData";
import { RowersPage } from "./RowersPage";
import { ASOF, ann, ben, prediction, predictions, rosterData } from "./rowersFixtures";

let wide = true;
vi.mock("../shell/useWide", () => ({ useWide: () => wide }));
vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({}) }));
const loadRosterData = vi.fn();
vi.mock("../predictions/rosterData", () => ({ loadRosterData: (...a: unknown[]) => loadRosterData(...a) }));
const loadWeekStart = vi.fn();
vi.mock("../calendar/calendarService", () => ({ loadWeekStart: (...a: unknown[]) => loadWeekStart(...a) }));
const rosterAttendance = vi.fn();
const athleteDetails = vi.fn();
const coachSetDeclaredBest = vi.fn();
vi.mock("./rowersService", () => ({
  rosterAttendance: (...a: unknown[]) => rosterAttendance(...a),
  athleteDetails: (...a: unknown[]) => athleteDetails(...a),
  coachEnteredBests: async () => [],
  coachSetDeclaredBest: (...a: unknown[]) => coachSetDeclaredBest(...a),
  rowerPosts: async () => [],
  rowerTests: async () => [],
  clubTests: async () => [],
  termMarks: async () => ({ marks: [], span: "this term" }),
}));

let answers: SquadPredictions = new Map();
const runner = async () => answers;

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>;
}

function open(path = "/rowers", data: RosterData = rosterData()) {
  loadRosterData.mockResolvedValue(data);
  // A data router, as the app's: the Add a test score form guards leaving with changes.
  const router = createMemoryRouter(
    [{ path: "/rowers/*", element: <><Where /><RowersPage clubId="c-1" clubName="Riverside BC" now={ASOF} runner={runner} /></> }],
    { initialEntries: [path] },
  );
  return render(<RouterProvider router={router} />);
}

const cards = () => screen.getAllByRole("listitem").filter((li) => li.querySelector(".rr-card"));
const rowOf = async (name: string) => (await screen.findByText(name, { selector: ".rr-name" })).closest("a") as HTMLElement;
const names = () => cards().map((li) => within(li).getByText(/Ann Archer|Ben Brook/).textContent);

beforeEach(() => {
  wide = true;
  answers = predictions({ [ann]: prediction(), [ben]: null });
  loadWeekStart.mockReset().mockResolvedValue("monday");
  rosterAttendance.mockReset().mockResolvedValue(new Map([[ann, { attended: 4, set: 5 }]]));
  athleteDetails.mockReset().mockResolvedValue({});
  loadRosterData.mockReset();
  coachSetDeclaredBest.mockReset().mockResolvedValue(undefined);
});

describe("RowersPage", () => {
  test("squadsButtonGoesToTheClubPagesSquads", async () => {
    open();
    await rowOf("Ann Archer");
    expect(screen.getByRole("link", { name: "Squads" })).toHaveAttribute("href", "/club#squads");
  });

  test("orderMenuSevenOrders", async () => {
    open();
    fireEvent.click(await screen.findByRole("button", { name: "All squads · Behind target" }));
    const sort = within(screen.getByRole("radiogroup", { name: "Sort by" })).getAllByRole("radio");
    expect(sort.map((r) => within(r).getAllByText(/./)[0].textContent)).toEqual([
      "Behind target", "On target", "Best to worst", "Worst to best", "Attendance", "Not logged", "Name",
    ]);
    // Behind target is the one on; the squads are there too, with how many each holds.
    expect(sort[0]).toHaveAttribute("aria-checked", "true");
    const squads = within(screen.getByRole("radiogroup", { name: "Squad" })).getAllByRole("radio");
    expect(squads.map((r) => r.textContent)).toEqual(["All squads2 rowers\u2713", "Novices1 rower", "Seniors1 rower"]);
  });

  test("anOrderAndASquadApplyOnDoneAndResetGoesBack", async () => {
    open();
    await rowOf("Ann Archer");
    // Behind target first: Ben (nothing since 20 Sep) is furthest behind.
    expect(names()).toEqual(["Ben Brook", "Ann Archer"]);
    fireEvent.click(screen.getByRole("button", { name: "All squads · Behind target" }));
    fireEvent.click(screen.getByRole("radio", { name: /Name/ }));
    // Nothing applies until Done.
    expect(names()).toEqual(["Ben Brook", "Ann Archer"]);
    fireEvent.click(screen.getByRole("radio", { name: /Novices/ }));
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(names()).toEqual(["Ann Archer"]);
    expect(screen.getByRole("button", { name: "Novices · Name" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "This week · 1 rower" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Novices · Name" }));
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.getByRole("button", { name: "All squads · Behind target" })).toBeInTheDocument();
    expect(names()).toEqual(["Ben Brook", "Ann Archer"]);
  });

  test("rowShowsWeekAndPredicted", async () => {
    open();
    const row = await rowOf("Ann Archer");
    // The iPhone's words: km against the target, sessions, the PB, the predicted time with its range, attendance.
    expect(row).toHaveTextContent("22.0 / 70 km this week");
    expect(row).toHaveTextContent("3 sessions");
    expect(row).toHaveTextContent("2k PB 7:05.2");
    expect(row).toHaveTextContent("Predicted 7:01 ±4s");
    expect(row).toHaveTextContent("80% attendance");
    expect(row).toHaveTextContent("Novices");
    // Ben has no prediction and no PB.
    const ben = await rowOf("Ben Brook");
    expect(ben).toHaveTextContent("2k PB —");
    expect(ben).toHaveTextContent("Predicted —");
    expect(ben).not.toHaveTextContent("attendance");
  });

  test("flagsShown", async () => {
    open();
    const ben = await rowOf("Ben Brook");
    expect(within(ben).getByText("No session in 17 days")).toHaveClass("rc-chip-warning");
    const ann = await rowOf("Ann Archer");
    expect(ann.querySelector(".rc-chip")).toBeNull();
    // The header figures: one behind target (Ben), one flagged, the squad's attendance.
    const tiles = document.querySelector(".rr-stats") as HTMLElement;
    expect(tiles).toHaveTextContent("1behind target");
    expect(tiles).toHaveTextContent("1flagged");
    expect(tiles).toHaveTextContent("80%attendance");
  });

  test("aTargetBarIsRedOnlyWhileBehind", async () => {
    open();
    await rowOf("Ann Archer");
    const fills = cards().map((li) => li.querySelector(".rc-target-fill") as HTMLElement);
    // Ben first (behind), then Ann (on target, 22 of 70 km).
    expect(fills[0]).toHaveClass("rc-target-behind");
    expect(fills[1]).not.toHaveClass("rc-target-behind");
    expect(parseFloat(fills[1].style.width)).toBeCloseTo((22_000 / 70_000) * 100, 2);
  });

  test("wideShowsTheFirstRowersPageBesideTheList", async () => {
    open();
    // The first in the order: Ben.
    expect(await screen.findByRole("article", { name: "Ben Brook" })).toBeInTheDocument();
    expect(screen.getByText("Ben Brook", { selector: ".rr-name" }).closest("a")).toHaveAttribute("aria-current", "true");
    fireEvent.click(screen.getByText("Ann Archer", { selector: ".rr-name" }));
    expect(await screen.findByRole("article", { name: "Ann Archer" })).toBeInTheDocument();
    expect(screen.getByTestId("where")).toHaveTextContent("/rowers/ann");
  });

  test("aRowerTheFilterHidesGivesWayToTheFirst", async () => {
    open(`/rowers/${ben}`);
    await screen.findByRole("article", { name: "Ben Brook" });
    fireEvent.click(screen.getByRole("button", { name: "All squads · Behind target" }));
    fireEvent.click(screen.getByRole("radio", { name: /Novices/ }));
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(await screen.findByRole("article", { name: "Ann Archer" })).toBeInTheDocument();
  });

  test("narrowShowsTheListThenTheRowerWithBack", async () => {
    wide = false;
    open();
    await rowOf("Ann Archer");
    expect(screen.queryByRole("article")).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("Ann Archer", { selector: ".rr-name" }));
    expect(await screen.findByRole("article", { name: "Ann Archer" })).toBeInTheDocument();
    expect(screen.queryByText("Predictions and flags come from the Pace Engine.")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByTestId("where")).toHaveTextContent(/^\/rowers$/);
    expect(await screen.findByText("Predictions and flags come from the Pace Engine.")).toBeInTheDocument();
  });

  test("anUnknownRowerSaysSo", async () => {
    wide = false;
    open("/rowers/nobody");
    expect(await screen.findByRole("alert")).toHaveTextContent("That rower isn’t in your club.");
  });

  test("aClubWithNoRowersSaysSo", async () => {
    open("/rowers", rosterData({ profiles: [], squads: [], totals: [], sessions: [], twoKs: [] }));
    expect(await screen.findByText("Nobody who rows is in Riverside BC yet.")).toBeInTheDocument();
  });

  test("aFailedLoadShowsTheMessageAndTryAgainWorks", async () => {
    loadRosterData.mockRejectedValueOnce(new Error("permission denied"));
    render(
      <MemoryRouter initialEntries={["/rowers"]}>
        <Routes><Route path="/rowers/*" element={<RowersPage clubId="c-1" now={ASOF} runner={runner} />} /></Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t load your rowers. permission denied");
    loadRosterData.mockResolvedValue(rosterData());
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Ann Archer", { selector: ".rr-name" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  test("theWeekStartsOnTheClubsDay", async () => {
    // Ann rowed 5 km on Sunday 4 Oct: last week with Monday starts, this week with Sunday starts.
    const data = rosterData();
    data.totals.push({ user_id: ann, day: "2026-10-04", distance_m: 5_000, session_count: 1 });
    open("/rowers", data);
    expect(await rowOf("Ann Archer")).toHaveTextContent("22.0 / 70 km this week");
    expect(loadWeekStart).toHaveBeenCalledWith(expect.anything(), "c-1");
    cleanup();
    loadWeekStart.mockResolvedValue("sunday");
    open("/rowers", data);
    expect(await rowOf("Ann Archer")).toHaveTextContent("27.0 / 70 km this week");
  });

  test("aFailedAttendanceReadStillShowsTheList", async () => {
    rosterAttendance.mockRejectedValue(new Error("no calendar yet"));
    open();
    const row = await rowOf("Ann Archer");
    expect(row).not.toHaveTextContent("attendance");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  test("aFailedPredictionRunShowsWhyAndKeepsTheList", async () => {
    loadRosterData.mockResolvedValue(rosterData());
    const failing = async () => { throw new Error("engine fell over"); };
    render(
      <MemoryRouter initialEntries={["/rowers"]}>
        <Routes><Route path="/rowers/*" element={<RowersPage clubId="c-1" now={ASOF} runner={failing} />} /></Routes>
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Predictions couldn’t be worked out. engine fell over"));
    expect(screen.getByText("Ann Archer", { selector: ".rr-name" })).toBeInTheDocument();
  });

  test("theListWaitsForThePredictionsAndNoRowerFlipsWhenTheyArrive", async () => {
    let finish: (p: SquadPredictions) => void = () => undefined;
    const deferred = () => new Promise<SquadPredictions>((resolve) => { finish = resolve; });
    loadRosterData.mockResolvedValue(rosterData());
    render(
      <MemoryRouter initialEntries={["/rowers"]}>
        <Routes><Route path="/rowers/*" element={<RowersPage clubId="c-1" now={ASOF} runner={deferred} />} /></Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByText("Working out predictions…")).toBeInTheDocument();
    // The roster has loaded and the run has started, but no card, no tile and no rower's page shows yet.
    await waitFor(() => expect(loadRosterData).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByText("Ann Archer", { selector: ".rr-name" })).not.toBeInTheDocument();
    expect(screen.queryByText("behind target")).not.toBeInTheDocument();
    expect(screen.queryByRole("article")).not.toBeInTheDocument();
    finish(answers);
    // Ben is the first in the order and is the one shown from the first card on.
    expect(await screen.findByRole("article", { name: "Ben Brook" })).toBeInTheDocument();
    expect(screen.queryByText("Working out predictions…")).not.toBeInTheDocument();
    expect(screen.queryByRole("article", { name: "Ann Archer" })).not.toBeInTheDocument();
  });

  test("wideAnUnknownRowerSaysSoInsteadOfShowingTheFirst", async () => {
    open("/rowers/nobody");
    expect(await screen.findByRole("alert")).toHaveTextContent("That rower isn’t in your club.");
    expect(screen.queryByRole("article")).not.toBeInTheDocument();
  });

  test("theDayMovesOnWhenTheTabIsShownOnALaterDay", async () => {
    const days: Date[] = [];
    loadRosterData.mockImplementation(async (_c: unknown, _id: unknown, asOf: Date) => { days.push(asOf); return rosterData(); });
    const page = (now: Date) => (
      <MemoryRouter initialEntries={["/rowers"]}>
        <Routes><Route path="/rowers/*" element={<RowersPage clubId="c-1" now={now} runner={runner} />} /></Routes>
      </MemoryRouter>
    );
    const view = render(page(ASOF));
    await rowOf("Ann Archer");
    expect(days).toHaveLength(1);
    // The same day shown again: nothing reloads.
    document.dispatchEvent(new Event("visibilitychange"));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(days).toHaveLength(1);
    // The next morning, the tab shown again: the whole page is worked out as of the new day.
    const morning = new Date(2026, 9, 8, 9);
    view.rerender(page(morning));
    document.dispatchEvent(new Event("visibilitychange"));
    await waitFor(() => expect(days).toHaveLength(2));
    expect(days[1]).toEqual(morning);
  });

  test("tryAgainWorksOutTheDayAgain", async () => {
    const days: Date[] = [];
    loadRosterData.mockImplementationOnce(async () => { throw new Error("offline"); });
    loadRosterData.mockImplementation(async (_c: unknown, _id: unknown, asOf: Date) => { days.push(asOf); return rosterData(); });
    render(
      <MemoryRouter initialEntries={["/rowers"]}>
        <Routes><Route path="/rowers/*" element={<RowersPage clubId="c-1" now={ASOF} runner={runner} />} /></Routes>
      </MemoryRouter>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    await rowOf("Ann Archer");
    expect(days).toEqual([ASOF]);
  });

  test("predictionRefreshesAfterSave", async () => {
    open("/rowers/ann/test/new");
    const dialog = await screen.findByRole("dialog", { name: "Add a test score" });
    expect(await screen.findByText("7:01")).toBeInTheDocument();
    answers = predictions({ [ann]: prediction(415), [ben]: null });
    loadRosterData.mockImplementation(async () => rosterData()); // a new read, as the database gives
    fireEvent.change(within(dialog).getByLabelText("Time"), { target: { value: "6:55.0" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    // The roster is read again and the predictions worked out again with the score: Ann's new time (6:55) shows.
    await waitFor(() => expect(loadRosterData).toHaveBeenCalledTimes(2));
    expect(coachSetDeclaredBest).toHaveBeenCalledWith(expect.anything(), ann, 2000, 415_000, "2026-10-07");
    expect(await screen.findByText("6:55")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByTestId("where")).toHaveTextContent("/rowers/ann");
  });
});
