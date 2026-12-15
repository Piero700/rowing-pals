import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { Prediction } from "../../paceEngine";
import type { SquadPredictions } from "../predictions/computePredictions";
import type { RosterData } from "../predictions/rosterData";
import type { ClubMember, ClubTerm } from "../rules/calendarTypes";
import { ASOF, ann, ben, prediction, rosterData } from "../rowers/rowersFixtures";
import type { AttendanceReads } from "../rowers/rowersService";
import { VersionProvider } from "../version/VersionContext";
import { ComparePage } from "./ComparePage";
import type { CompareData } from "./compareService";
import type { Period } from "./compareRules";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({}) }));
const loadCompare = vi.fn();
const compareTerms = vi.fn();
vi.mock("./compareService", () => ({
  loadCompare: (...a: unknown[]) => loadCompare(...a),
  compareTerms: (...a: unknown[]) => compareTerms(...a),
}));

const cat = "cat"; // a cox
const dan = "dan"; // no iPhone: no erg posts

function data(): RosterData {
  const base = rosterData();
  return {
    ...base,
    profiles: [
      ...base.profiles,
      { id: cat, display_name: "Cat Cole", avatar_path: null, category: "senior", gender: "F", is_private: false, is_coach: null, weekly_target_m: 0, created_at: "2026-01-01T09:00:00Z" },
      { id: dan, display_name: "Dan Dale", avatar_path: null, category: "novice", gender: "M", is_private: false, is_coach: null, weekly_target_m: 0, created_at: "2026-01-01T09:00:00Z" },
    ],
    sessions: [
      ...base.sessions,
      // Ann early in the period: a 10k at 2:02, against 2:00 late on.
      { user_id: ann, id: "s0", session_date: "2026-09-15", zone: "UT2", rpe: 5, segments: [{ id: "g0", label: "main", position: 0, distance_m: 10_000, time_ms: 2_440_000, split_ms: 122_000, rate: 20, rep_distance_m: null }] },
      { user_id: ben, id: "s3", session_date: "2026-09-20", zone: "UT2", rpe: 5, segments: [{ id: "g3", label: "main", position: 0, distance_m: 5_000, time_ms: 1_200_000, split_ms: 120_000, rate: 20, rep_distance_m: null }] },
    ],
  };
}

const members: ClubMember[] = [
  { id: ann, displayName: "Ann Archer", side: "bow", gender: "F", category: "novice" },
  { id: ben, displayName: "Ben Brook", side: "stroke", gender: "M", category: "senior" },
  { id: cat, displayName: "Cat Cole", side: "cox", gender: "F", category: "senior" },
  { id: dan, displayName: "Dan Dale", side: null, gender: "M", category: "novice" },
];

function reads(): AttendanceReads {
  const rep = (position: number) => ({ sessionDate: "2026-10-01", position, label: "main", distanceM: 2000, timeMs: 410_000, splitMs: 102_500, rate: 27, repDistanceM: null });
  return {
    workouts: [{ id: "w1", workoutDate: "2026-10-01", title: "3 × 2k", pieces: [{ kind: "distance", value: 2000, reps: 3, restMs: null, rateMin: null, rateMax: null, splitMs: null }] }],
    audiences: new Map([["w1", new Set([ann, ben])]]),
    posted: new Map([["w1", new Set([ann])]]),
    practices: [],
    marks: [],
    linked: [{ userId: ann, workoutId: "w1", segments: [rep(0), rep(1), rep(2)] }],
  };
}

const compareData = (): CompareData => ({ data: data(), members, reads: reads(), readsError: null });

/** A showable prediction (computePredictions keeps only these; Compare checks again, as compareRules does). */
const shown = (seconds: number): Prediction => ({ ...prediction(seconds), confidenceScore: "High" }) as Prediction;

/** Ann 7:05 → 7:01 over the four weeks (−1.0 s/500m); Ben 6:40 → 6:41 (+0.3). */
function answers(asOfs: Date[]): SquadPredictions {
  const day = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const line = (start: number, end: number) => new Map<string, Prediction | null>(asOfs.map((d, i) => [day(d), shown(start + ((end - start) * i) / Math.max(1, asOfs.length - 1))]));
  return new Map([[ann, line(425, 421)], [ben, line(400, 401.2)], [cat, new Map()], [dan, new Map()]]);
}

let runner = async (_data: RosterData, asOfs: Date[]) => answers(asOfs);

function open(path = "/compare") {
  loadCompare.mockResolvedValue(compareData());
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/compare" element={<ComparePage clubId="c-1" now={ASOF} runner={runner} />} />
      </Routes>
    </MemoryRouter>,
  );
}

const row = (name: string) => screen.getByRole("rowheader", { name }).closest("tr") as HTMLElement;
const bodyNames = () => screen.getAllByRole("rowheader").map((h) => h.textContent);
const settledTable = async () => waitFor(() => expect(within(row("Ann Archer")).getByText("7:01")).toBeInTheDocument());

beforeEach(() => {
  runner = async (_data, asOfs) => answers(asOfs);
  loadCompare.mockReset();
  compareTerms.mockReset().mockResolvedValue([]);
});
afterEach(cleanup);

describe("ComparePage", () => {
  test("periodChoices", async () => {
    const term: ClubTerm = { id: "t1", name: "Michaelmas", startsOn: "2026-09-28", endsOn: "2026-12-12" };
    compareTerms.mockResolvedValue([term]);
    open();
    const group = screen.getByRole("group", { name: "Period" });
    expect(within(group).getAllByRole("button").map((b) => b.textContent)).toEqual(["4 weeks", "This term", "Your dates"]);
    expect(within(group).getByRole("button", { name: "4 weeks" })).toHaveAttribute("aria-pressed", "true");
    await settledTable();
    const period = () => loadCompare.mock.calls[loadCompare.mock.calls.length - 1][2] as Period;
    expect(period()).toEqual({ from: new Date(2026, 8, 10), to: new Date(2026, 9, 7) });

    fireEvent.click(within(group).getByRole("button", { name: "This term" }));
    await waitFor(() => expect(period()).toEqual({ from: new Date(2026, 8, 28), to: new Date(2026, 9, 7) }));

    fireEvent.click(within(group).getByRole("button", { name: "Your dates" }));
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-09-01" } });
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2026-09-30" } });
    await waitFor(() => expect(period()).toEqual({ from: new Date(2026, 8, 1), to: new Date(2026, 8, 30) }));
    // The roster is read from the period's first day, the earliest day predicted.
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-10-02" } });
    expect(await screen.findByText("Choose a first day on or before the last.")).toBeInTheDocument();
  });

  test("everyColumnSorts", async () => {
    open();
    await settledTable();
    expect(bodyNames()).toEqual(["Ann Archer", "Ben Brook", "Cat Cole", "Dan Dale"]);
    const table = () => within(screen.getAllByRole("table")[0]);
    const sortBy = (name: RegExp) => fireEvent.click(table().getByRole("button", { name }));
    const header = (name: RegExp) => table().getByRole("button", { name }).closest("th") as HTMLElement;

    sortBy(/^Rower/);
    expect(header(/^Rower/)).toHaveAttribute("aria-sort", "descending");
    expect(bodyNames()).toEqual(["Dan Dale", "Cat Cole", "Ben Brook", "Ann Archer"]);

    sortBy(/^2k$/); // fastest first, no 2k last
    expect(header(/^2k$/)).toHaveAttribute("aria-sort", "ascending");
    expect(bodyNames()).toEqual(["Ben Brook", "Ann Archer", "Cat Cole", "Dan Dale"]);

    sortBy(/^Improved/); // most faster first
    expect(bodyNames()).toEqual(["Ann Archer", "Ben Brook", "Cat Cole", "Dan Dale"]);
    sortBy(/^Improved/);
    expect(header(/^Improved/)).toHaveAttribute("aria-sort", "descending");
    expect(bodyNames()).toEqual(["Ben Brook", "Ann Archer", "Cat Cole", "Dan Dale"]);

    sortBy(/^Attendance$/);
    expect(bodyNames()).toEqual(["Ben Brook", "Ann Archer", "Cat Cole", "Dan Dale"]);

    sortBy(/^Volume$/);
    expect(bodyNames()).toEqual(["Ben Brook", "Ann Archer", "Cat Cole", "Dan Dale"]);
    expect(within(row("Ann Archer")).getByText("52.0 km")).toBeInTheDocument();

    sortBy(/^3 × 2k · Thu/); // the latest set workout names its column
    expect(header(/^3 × 2k · Thu/)).toHaveAttribute("aria-sort", "ascending");
    expect(bodyNames()[0]).toBe("Ann Archer");
    expect(within(row("Ann Archer")).getByText("1:42.5")).toBeInTheDocument();
  });

  test("noErgPostsOffersTestScore", async () => {
    open();
    await settledTable();
    const danRow = within(row("Dan Dale"));
    expect(danRow.getAllByText("No erg posts")).toHaveLength(2); // 2k and Improved, never a blank
    expect(danRow.getByRole("link", { name: "Add a test score" })).toHaveAttribute("href", "/rowers/dan/test/new");
    // A cox says Cox, and has no test score to add.
    const catRow = within(row("Cat Cole"));
    expect(catRow.getAllByText("Cox")).toHaveLength(2);
    expect(catRow.queryByRole("link", { name: "Add a test score" })).not.toBeInTheDocument();
  });

  test("tickActions", async () => {
    open();
    await settledTable();
    expect(screen.queryByRole("link", { name: "Crew a boat with these" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox", { name: "Tick Ann Archer" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Tick Ben Brook" }));
    expect(screen.getByText("2 ticked")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Crew a boat with these" })).toHaveAttribute("href", "/boats/new?with=ann,ben");
    const message = screen.getByRole("link", { name: "Message them" });
    // As Remind does: WhatsApp with the greeting filled in, first names only, and the coach picks the chat.
    expect(message).toHaveAttribute("href", `https://wa.me/?text=${encodeURIComponent("Hi Ann and Ben,")}`);
    expect(message).toHaveAttribute("target", "_blank");
    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(screen.getByText("0 ticked")).toBeInTheDocument();
  });

  test("chartDotPerRowerInGroupColour", async () => {
    open();
    await settledTable();
    const chart = screen.getByRole("group", { name: /Getting faster \(s\/500m\) against Attendance/ });
    const dots = within(chart).getAllByRole("button");
    expect(dots.map((d) => d.getAttribute("aria-label"))).toEqual([
      "Ann Archer, Attendance 100%, Getting faster −1.0 s",
      "Ben Brook, Attendance 0%, Getting faster +0.3 s",
    ]);
    expect(dots[0].querySelector(".cmp-dot-svg")).toHaveClass("cmp-group-noviceWomen");
    expect(dots[1].querySelector(".cmp-dot-svg")).toHaveClass("cmp-group-seniorMen");
    // Each dot is named on the chart too, so its colour is never the only way to tell.
    expect(within(dots[0]).getByText("Ann")).toBeInTheDocument();
  });

  test("tapDotTicks", async () => {
    open();
    await settledTable();
    const dot = screen.getByRole("button", { name: /^Ben Brook, Attendance/ });
    expect(dot).toHaveAttribute("tabindex", "0");
    fireEvent.click(dot);
    expect(screen.getByRole("checkbox", { name: "Tick Ben Brook" })).toBeChecked();
    expect(dot).toHaveAttribute("aria-pressed", "true");
    fireEvent.keyDown(dot, { key: "Enter" });
    expect(screen.getByRole("checkbox", { name: "Tick Ben Brook" })).not.toBeChecked();
  });

  test("quadrantLabelsOnlyForAttendanceByFaster", async () => {
    open();
    await settledTable();
    expect(screen.getByText("Push: missing and not faster")).toBeInTheDocument();
    expect(screen.getByText("Coming and getting faster")).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole("group", { name: "Across" })).getByRole("button", { name: "Erg volume" }));
    expect(screen.queryByTestId("cmp-quadrants")).not.toBeInTheDocument();
    expect(screen.queryByText("Push: missing and not faster")).not.toBeInTheDocument();
    fireEvent.click(within(screen.getByRole("group", { name: "Across" })).getByRole("button", { name: "Attendance" }));
    fireEvent.click(within(screen.getByRole("group", { name: "Up" })).getByRole("button", { name: "2k speed" }));
    expect(screen.queryByTestId("cmp-quadrants")).not.toBeInTheDocument();
    // The other way round: Getting faster across, attendance up, still names the corners.
    fireEvent.click(within(screen.getByRole("group", { name: "Across" })).getByRole("button", { name: "Getting faster" }));
    fireEvent.click(within(screen.getByRole("group", { name: "Up" })).getByRole("button", { name: "Attendance" }));
    expect(screen.getByTestId("cmp-quadrants")).toBeInTheDocument();
    expect(screen.getByText("Push: missing and not faster")).toBeInTheDocument();
  });

  test("everyPairOfMeasuresCanBeChosenButNeverOneTwice", async () => {
    open();
    await settledTable();
    const names = ["Attendance", "Erg volume", "2k speed", "Getting faster", "Set workout"];
    const across = () => within(screen.getByRole("group", { name: "Across" }));
    const up = () => within(screen.getByRole("group", { name: "Up" }));
    expect(across().getAllByRole("button").map((b) => b.textContent)).toEqual(names);
    expect(up().getAllByRole("button").map((b) => b.textContent)).toEqual(names);
    for (const a of names) {
      for (const u of names) {
        if (a === u) continue;
        // Move Up out of the way first when it holds the measure wanted across.
        if (up().getByRole("button", { name: a }).getAttribute("aria-pressed") === "true") {
          fireEvent.click(up().getByRole("button", { name: names.find((n) => n !== a && n !== u) as string }));
        }
        fireEvent.click(across().getByRole("button", { name: a }));
        fireEvent.click(up().getByRole("button", { name: u }));
        expect(across().getByRole("button", { name: a })).toHaveAttribute("aria-pressed", "true");
        expect(up().getByRole("button", { name: u })).toHaveAttribute("aria-pressed", "true");
        // The measure across can't also be chosen up, and the other way round.
        expect(up().getByRole("button", { name: a })).toBeDisabled();
        expect(across().getByRole("button", { name: u })).toBeDisabled();
      }
    }
  });

  test("chartSaysWhoIsLeftOffAndWhy", async () => {
    open();
    await settledTable();
    expect(screen.getByText("Left off: Cat Cole (cox), Dan Dale (no erg posts).")).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole("group", { name: "Up" })).getByRole("button", { name: "Set workout" }));
    expect(screen.getByText("Left off: Ben Brook (no set workout result), Cat Cole (cox), Dan Dale (no erg posts).")).toBeInTheDocument();
  });

  test("tapTargetsAre44px", async () => {
    open();
    await settledTable();
    const tick = screen.getByRole("checkbox", { name: "Tick Ann Archer" });
    // The label fills the cell (at least 44 px each way in the stylesheet), so the whole cell ticks.
    expect(tick.closest("label")).toHaveClass("cmp-tick-label");
    fireEvent.click(tick.closest("label") as HTMLElement);
    expect(tick).toBeChecked();
    // A dot's target is 44 px across on screen: 22 chart units at the chart's own size (no ResizeObserver here).
    expect(screen.getAllByTestId("cmp-hit")[0]).toHaveAttribute("r", "22");
  });

  test("overTimeNamesLineEnds", async () => {
    open();
    await settledTable();
    fireEvent.click(screen.getByRole("checkbox", { name: "Tick Ann Archer" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Tick Ben Brook" }));
    expect(screen.getByTestId("line-end-ann")).toHaveTextContent("Ann 7:01");
    expect(screen.getByTestId("line-end-ben")).toHaveTextContent("Ben 6:41");
    // A point per prediction day (the period's start, each week, its end), each named.
    const chart = screen.getByRole("group", { name: "Predicted 2k over time" });
    expect(within(chart).getAllByRole("img", { name: /^Ann Archer, / })).toHaveLength(5);
    expect(within(chart).getByRole("img", { name: "Ann Archer, Thu 10 Sep, 7:05" })).toHaveAttribute("tabindex", "0");
  });

  test("improvedOpensBreakdown", async () => {
    open();
    await settledTable();
    const improved = within(row("Ann Archer")).getByRole("button", { name: /Improved, −1\.0 s/ });
    expect(improved).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(improved);
    expect(improved).toHaveAttribute("aria-expanded", "true");
    const breakdown = document.getElementById("cmp-breakdown-ann") as HTMLElement;
    expect(within(breakdown).getByText("10k")).toBeInTheDocument();
    expect(within(breakdown).getByText("−2.0 s")).toBeInTheDocument();
    fireEvent.click(improved);
    expect(document.getElementById("cmp-breakdown-ann")).toBeNull();
  });

  test("theNewVersionsBreakdownSaysWhatThePredictionIsMadeFromAndTheOldOneDoesNot", async () => {
    const inVersion = async (version: "old" | "new") => {
      localStorage.setItem("rp.coach.version", version);
      loadCompare.mockResolvedValue(compareData());
      render(
        <VersionProvider>
          <MemoryRouter initialEntries={["/compare"]}>
            <Routes><Route path="/compare" element={<ComparePage clubId="c-1" now={ASOF} runner={runner} />} /></Routes>
          </MemoryRouter>
        </VersionProvider>,
      );
      await settledTable();
      fireEvent.click(within(row("Ann Archer")).getByRole("button", { name: /Improved, −1\.0 s/ }));
      return document.getElementById("cmp-breakdown-ann") as HTMLElement;
    };
    const newBreakdown = within(await inVersion("new"));
    fireEvent.click(newBreakdown.getByRole("button", { name: /^On 7 Oct: From \d+ pieces?, .* · High confidence$/ }));
    const hrefs = newBreakdown.getAllByRole("link").map((a) => a.getAttribute("href"));
    expect(hrefs).toContain("/rowers/ann/post/s1");
    cleanup();
    expect(within(await inVersion("old")).queryByText(/^From /)).toBeNull();
    localStorage.clear();
  });

  test("loadingDoesNotBlock", async () => {
    runner = () => new Promise(() => {});
    open();
    await waitFor(() => expect(row("Ann Archer")).toBeInTheDocument());
    expect(within(row("Ann Archer")).getAllByText("…")).toHaveLength(2); // 2k and Improved
    expect(within(row("Ann Archer")).getByText("100%")).toBeInTheDocument();
    expect(within(row("Dan Dale")).getAllByText("No erg posts")).toHaveLength(2);
    // Above the table, and in the chart, which plots predictions by default.
    expect(screen.getAllByText("Working out predictions…")).toHaveLength(2);
    expect(within(screen.getByRole("region", { name: "Compare chart · one dot per rower" })).getByText("Working out predictions…")).toBeInTheDocument();
    // Sorted by 2k while those cells are "…": nothing jumps, waiting rows go last in name order.
    fireEvent.click(within(screen.getByRole("table")).getByRole("button", { name: /^2k$/ }));
    expect(bodyNames()).toEqual(["Ann Archer", "Ben Brook", "Cat Cole", "Dan Dale"]);
  });

  test("setWorkoutPartSaysHowManyOfHowManyAndSortsAfterFullResults", async () => {
    const value = compareData();
    const rep = (position: number) => ({ sessionDate: "2026-10-01", position, label: "main", distanceM: 2000, timeMs: 400_000, splitMs: 100_000, rate: 27, repDistanceM: null });
    value.reads.linked.push({ userId: ben, workoutId: "w1", segments: [rep(0), rep(1)] });
    value.reads.posted.get("w1")?.add(ben);
    loadCompare.mockResolvedValue(value);
    render(
      <MemoryRouter initialEntries={["/compare"]}>
        <Routes><Route path="/compare" element={<ComparePage clubId="c-1" now={ASOF} runner={runner} />} /></Routes>
      </MemoryRouter>,
    );
    await settledTable();
    expect(within(row("Ben Brook")).getByText("1:40.0")).toBeInTheDocument();
    expect(within(row("Ben Brook")).getByText("2 of 3")).toBeInTheDocument();
    // Ben's 1:40.0 is faster than Ann's 1:42.5 but only two of three reps: his comes after hers.
    fireEvent.click(within(screen.getAllByRole("table")[0]).getByRole("button", { name: /^3 × 2k · Thu/ }));
    expect(bodyNames().slice(0, 2)).toEqual(["Ann Archer", "Ben Brook"]);
  });

  test("volumeReadsZeroLikeTheChart", async () => {
    open();
    await settledTable();
    expect(within(row("Dan Dale")).getByText("0.0 km")).toBeInTheDocument();
  });

  test("yourDatesSayWhatIsWrongAndCountToToday", async () => {
    open();
    await settledTable();
    fireEvent.click(screen.getByRole("button", { name: "Your dates" }));
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-10-09" } });
    expect(await screen.findByText("The first day can’t be after today.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-09-20" } });
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2026-10-30" } });
    expect(await screen.findByText("Counted to today, Wed 7 Oct: nothing after today is in yet.")).toBeInTheDocument();
    await waitFor(() => expect(loadCompare.mock.calls[loadCompare.mock.calls.length - 1][2]).toEqual({ from: new Date(2026, 8, 20), to: new Date(2026, 9, 7) }));
  });

  test("aFailedMembersReadFailsTheLoadWithTryAgain", async () => {
    // loadCompare rejects when the members can't be read (compareService.test covers that it does).
    loadCompare.mockRejectedValueOnce(new Error("members: permission denied"));
    render(
      <MemoryRouter initialEntries={["/compare"]}>
        <Routes><Route path="/compare" element={<ComparePage clubId="c-1" now={ASOF} runner={runner} />} /></Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByText("Couldn’t load your rowers. members: permission denied")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  test("aFailedTermsReadSaysSoNotNoTerm", async () => {
    compareTerms.mockRejectedValueOnce(new Error("club_terms: permission denied"));
    open();
    await settledTable();
    fireEvent.click(screen.getByRole("button", { name: "This term" }));
    expect(await screen.findByText("Couldn’t load your club’s terms. club_terms: permission denied")).toBeInTheDocument();
    expect(screen.queryByText(/no term yet/)).not.toBeInTheDocument();
    compareTerms.mockResolvedValue([{ id: "t1", name: "Michaelmas", startsOn: "2026-09-28", endsOn: "2026-12-12" }]);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(loadCompare.mock.calls[loadCompare.mock.calls.length - 1][2]).toEqual({ from: new Date(2026, 8, 28), to: new Date(2026, 9, 7) }));
  });

  test("changingThePeriodMidLoadNeverShowsTheOldPeriodsNumbers", async () => {
    let finishWeeks: (v: CompareData) => void = () => {};
    const old = compareData();
    old.data.totals = [{ user_id: ann, day: "2026-10-05", distance_m: 99_000, session_count: 9 }];
    loadCompare.mockImplementationOnce(() => new Promise<CompareData>((resolve) => { finishWeeks = resolve; }));
    compareTerms.mockResolvedValue([{ id: "t1", name: "Michaelmas", startsOn: "2026-09-28", endsOn: "2026-12-12" }]);
    loadCompare.mockResolvedValue(compareData());
    render(
      <MemoryRouter initialEntries={["/compare"]}>
        <Routes><Route path="/compare" element={<ComparePage clubId="c-1" now={ASOF} runner={runner} />} /></Routes>
      </MemoryRouter>,
    );
    await waitFor(() => expect(loadCompare).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole("button", { name: "This term" }));
    await settledTable();
    // The four weeks' load answers late: its 99.0 km never shows.
    finishWeeks(old);
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByText("99.0 km")).not.toBeInTheDocument();
    expect(within(row("Ann Archer")).getByText("52.0 km")).toBeInTheDocument();
  });

  test("chartsScaleTapTargetsAndTextOnceTheirSvgAppearsAfterPending", async () => {
    // A browser where every chart is drawn 600 px wide: 2 chart units per screen px (both charts are 1,200 units wide).
    const observed: Element[] = [];
    let disconnects = 0;
    vi.stubGlobal("ResizeObserver", class {
      constructor(private callback: () => void) {}
      observe(el: Element) { observed.push(el); this.callback(); }
      unobserve() {}
      disconnect() { disconnects += 1; }
    });
    const rect = vi.spyOn(SVGElement.prototype, "getBoundingClientRect").mockReturnValue({ width: 600, height: 200 } as DOMRect);
    let settle: (p: SquadPredictions) => void = () => {};
    let runs = 0;
    runner = (_data, asOfs) => new Promise((resolve) => { runs += 1; settle = () => resolve(answers(asOfs)); });
    compareTerms.mockResolvedValue([{ id: "t1", name: "Michaelmas", startsOn: "2026-09-28", endsOn: "2026-12-12" }]);
    try {
      open();
      // Pending first: no svg yet, so nothing to measure.
      await waitFor(() => expect(row("Ann Archer")).toBeInTheDocument());
      expect(screen.queryAllByTestId("cmp-hit")).toHaveLength(0);
      settle(new Map());
      await settledTable();
      // The svg came later and was still measured: 44 px across is 44 units of radius 22 × 2; 13 px text is 26 units.
      await waitFor(() => expect(screen.getAllByTestId("cmp-hit")[0]).toHaveAttribute("r", "44"));
      expect(screen.getByText("Ann", { selector: ".cmp-dot-name" })).toHaveStyle({ fontSize: "26px" });
      // Over time mounts its svg only once someone is ticked: it is measured too.
      fireEvent.click(screen.getByRole("checkbox", { name: "Tick Ann Archer" }));
      const point = within(screen.getByRole("group", { name: "Predicted 2k over time" })).getByRole("img", { name: "Ann Archer, Thu 10 Sep, 7:05" });
      await waitFor(() => expect(point.querySelector(".cmp-hit")).toHaveAttribute("r", "44"));
      expect(screen.getByTestId("line-end-ann")).toHaveStyle({ fontSize: "26px" });
      // A period change takes the chart away while it loads: the old svg's observer is dropped, and the new svg is
      // watched and scaled when it comes.
      const oldSvg = observed[observed.length - 1];
      const before = disconnects;
      fireEvent.click(screen.getByRole("button", { name: "This term" }));
      await waitFor(() => expect(disconnects).toBeGreaterThan(before));
      await waitFor(() => expect(runs).toBe(2));
      settle(new Map());
      await waitFor(() => expect(screen.getAllByTestId("cmp-hit")[0]).toHaveAttribute("r", "44"));
      expect(observed[observed.length - 1]).not.toBe(oldSvg);
    } finally {
      rect.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  test("withPreselectsThatRower", async () => {
    open("/compare?with=ben");
    await settledTable();
    expect(screen.getByRole("checkbox", { name: "Tick Ben Brook" })).toBeChecked();
    expect(screen.getByText("1 ticked")).toBeInTheDocument();
  });

  test("piecesFlagTicksTheRowerAndScrollsToPiecesOnce", async () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    try {
      open("/compare?with=ben&pieces=1");
      await settledTable();
      expect(screen.getByRole("checkbox", { name: "Tick Ben Brook" })).toBeChecked();
      expect(scroll).toHaveBeenCalledTimes(1);
      expect(scroll.mock.contexts[0]).toBe(document.getElementById("cmp-pieces"));
      // Changing the period loads again but never scrolls again.
      fireEvent.click(screen.getByRole("button", { name: "This term" }));
      fireEvent.click(screen.getByRole("button", { name: "4 weeks" }));
      await settledTable();
      expect(scroll).toHaveBeenCalledTimes(1);
    } finally {
      // @ts-expect-error jsdom has no scrollIntoView: restore that
      delete Element.prototype.scrollIntoView;
    }
  });

  test("aFailedLoadSaysSoWithTryAgain", async () => {
    loadCompare.mockRejectedValueOnce(new Error("permission denied"));
    render(
      <MemoryRouter initialEntries={["/compare"]}>
        <Routes><Route path="/compare" element={<ComparePage clubId="c-1" now={ASOF} runner={runner} />} /></Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByText("Couldn’t load your rowers. permission denied")).toBeInTheDocument();
    loadCompare.mockResolvedValue(compareData());
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await settledTable();
  });
});

describe("dense layout", () => {
  const openIn = (version: "old" | "new") => {
    localStorage.setItem("rp.coach.version", version);
    loadCompare.mockResolvedValue(compareData());
    return render(
      <VersionProvider>
        <MemoryRouter initialEntries={["/compare"]}>
          <Routes><Route path="/compare" element={<ComparePage clubId="c-1" now={ASOF} runner={runner} />} /></Routes>
        </MemoryRouter>
      </VersionProvider>,
    );
  };
  afterEach(() => localStorage.clear());

  test("theNewVersionPutsThePeriodTabsWithTheFiltersInOneToolbarRow", async () => {
    const { container } = openIn("new");
    await settledTable();
    const header = container.querySelector(".cmp-head") as HTMLElement;
    const bars = container.querySelectorAll(".cmp-toolbar");
    expect(bars).toHaveLength(1);
    expect(within(header).queryByRole("group", { name: "Period" })).toBeNull();
    expect(within(header).getByRole("heading", { name: "Compare" })).toBeInTheDocument();
    const bar = within(bars[0] as HTMLElement);
    expect(bar.getByRole("group", { name: "Period" })).toBeInTheDocument();
    expect(bar.getByRole("combobox", { name: "Squad" })).toBeInTheDocument();
    // The Period tabs come first in the row.
    expect((bars[0] as HTMLElement).firstElementChild).toBe(bar.getByRole("group", { name: "Period" }));
  });

  test("theOldVersionKeepsThePeriodTabsInTheHeader", async () => {
    const { container } = openIn("old");
    await settledTable();
    const header = container.querySelector(".cmp-head") as HTMLElement;
    expect(within(header).getByRole("group", { name: "Period" })).toBeInTheDocument();
    expect(container.querySelector(".cmp-toolbar")).toBeNull();
    expect(container.querySelector(".d-primary")).toBeNull();
  });

  test("pageHasOnePrimaryAction", async () => {
    const { container } = openIn("new");
    await settledTable();
    // Nothing ticked: no main action yet, and nothing in the header is filled.
    expect(container.querySelectorAll(".d-primary")).toHaveLength(0);
    fireEvent.click(screen.getByRole("checkbox", { name: "Tick Ann Archer" }));
    const primaries = container.querySelectorAll(".d-primary");
    expect(primaries).toHaveLength(1);
    expect(primaries[0]).toHaveTextContent("Crew a boat with these");
    expect(screen.getByRole("link", { name: "Message them" })).not.toHaveClass("d-primary");
    expect(screen.getByRole("button", { name: "Clear" })).not.toHaveClass("d-primary");
  });

  test("everySortHeadingStaysAButtonAndAnnouncesItsSort", async () => {
    openIn("new");
    await settledTable();
    const table = within(screen.getAllByRole("table")[0]);
    const name = table.getByRole("button", { name: /^Rower/ }).closest("th") as HTMLElement;
    expect(name).toHaveAttribute("aria-sort", "ascending");
    fireEvent.click(table.getByRole("button", { name: /^Rower/ }));
    expect(name).toHaveAttribute("aria-sort", "descending");
  });
});
