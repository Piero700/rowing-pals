import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import type { PredictionRunner } from "../../predictions/usePredictions";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { SquadPredictions } from "../../predictions/computePredictions";
import { ByVersion } from "../../version/ByVersion";
import { VersionProvider } from "../../version/VersionContext";
import { RowersPage } from "../RowersPage";
import { ASOF, ann, ben, prediction, rosterData } from "../rowersFixtures";
import { RowersPageV2 } from "./RowersPageV2";

vi.mock("../../shell/useWide", () => ({ useWide: () => true }));
vi.mock("../../../lib/supabase", () => ({ getSupabase: () => ({}) }));
const loadCompare = vi.fn();
vi.mock("../../compare/compareService", () => ({ loadCompare: (...a: unknown[]) => loadCompare(...a) }));
const loadRosterData = vi.fn();
vi.mock("../../predictions/rosterData", () => ({ loadRosterData: (...a: unknown[]) => loadRosterData(...a) }));
const loadWeekStart = vi.fn();
const loadNextWeek = vi.fn();
vi.mock("../../calendar/calendarService", () => ({
  loadWeekStart: (...a: unknown[]) => loadWeekStart(...a),
  loadNextWeek: (...a: unknown[]) => loadNextWeek(...a),
}));
const team = vi.hoisted(() => ({ loadMyClubRole: vi.fn(), loadClubMembers: vi.fn(), loadSquads: vi.fn(), loadSquadCoaches: vi.fn(), loadFollowUps: vi.fn() }));
vi.mock("../../club/clubService", () => ({ loadMyClubRole: team.loadMyClubRole, loadClubMembers: team.loadClubMembers, loadSquads: team.loadSquads }));
vi.mock("../../club/coachingTeamService", () => ({ loadSquadCoaches: team.loadSquadCoaches, loadFollowUps: team.loadFollowUps }));
vi.mock("../rowersService", () => ({ rosterAttendance: async () => new Map() }));
vi.mock("./RowerPageV2", () => ({ RowerPageV2: ({ rower }: { rower: { displayName: string } }) => <p>{`Rower page for ${rower.displayName}`}</p> }));

// Ann: predicted 7:01 now, 7:05 four weeks ago (−1.0 s/500m); Ben is the cox.
const shown = (seconds: number) => ({ ...prediction(seconds), confidenceScore: "High" }) as ReturnType<typeof prediction>;
const answers: SquadPredictions = new Map([[ann, new Map([["2026-09-10", shown(425)], ["2026-10-07", shown(421)]])]]);
const runner = async () => answers;

function Where() {
  const l = useLocation();
  return <p data-testid="where">{l.pathname + l.search}</p>;
}

function open(
  version: "old" | "new", path = "/rowers",
  o: { benSide?: string; runnerOverride?: PredictionRunner; nextWeekFails?: boolean } = {},
) {
  localStorage.setItem("rp.coach.version", version);
  const data = rosterData();
  loadCompare.mockResolvedValue({
    data, readsError: null,
    members: [
      { id: ann, displayName: "Ann Archer", side: "stroke", gender: "F", category: "novice" },
      { id: ben, displayName: "Ben Brook", side: o.benSide ?? "cox", gender: "M", category: "senior" },
    ],
    // Five workouts set for Ann in the period; she posted for four.
    reads: {
      workouts: [1, 2, 3, 4, 5].map((n) => ({ id: `w${n}`, workoutDate: `2026-09-1${n}`, title: `Piece ${n}`, pieces: [] })),
      audiences: new Map([1, 2, 3, 4, 5].map((n) => [`w${n}`, new Set([ann])])),
      posted: new Map([1, 2, 3, 4].map((n) => [`w${n}`, new Set([ann])])),
      practices: [], marks: [], linked: [],
    },
  });
  loadRosterData.mockResolvedValue(data);
  const practiceA = { id: "p1", cancelled: false, startsAt: new Date(2026, 9, 12, 7) };
  if (o.nextWeekFails) loadNextWeek.mockRejectedValue(new Error("down"));
  else loadNextWeek.mockResolvedValue({
    practices: [practiceA], audiences: { p1: new Set([ann]) }, responses: { p1: [{ userId: ann, answer: "available" }] },
  });
  render(
    <VersionProvider>
      <MemoryRouter initialEntries={[path]}>
        <Where />
        <Routes>
          <Route path="/rowers/*" element={
            <ByVersion old={<RowersPage clubId="c-1" clubName="Riverside BC" now={ASOF} runner={runner} />}
              new={<RowersPageV2 clubId="c-1" clubName="Riverside BC" now={ASOF} runner={o.runnerOverride ?? runner} />} />
          } />
        </Routes>
      </MemoryRouter>
    </VersionProvider>,
  );
}

const rowNames = () => screen.getAllByRole("row").slice(1).map((r) => within(r).getAllByRole("link")[0].textContent);

beforeEach(() => {
  for (const fn of Object.values(team)) fn.mockReset();
  team.loadMyClubRole.mockResolvedValue({ id: "u-me", role: "owner" });
  team.loadClubMembers.mockResolvedValue([{ id: "u-me", displayName: "Me Coach", isCoach: true }, { id: "u-sam", displayName: "Sam", isCoach: true }]);
  team.loadSquads.mockResolvedValue([]);
  team.loadSquadCoaches.mockResolvedValue(new Map());
  team.loadFollowUps.mockResolvedValue(new Map());
  loadWeekStart.mockReset().mockResolvedValue("monday");
  loadCompare.mockReset();
  loadNextWeek.mockReset();
});
afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("RowersPageV2", () => {
  test("theOldVersionRendersTodaysListNotTheTable", async () => {
    open("old");
    await screen.findByText("Ann Archer", { selector: ".rr-name" });
    expect(screen.queryByRole("table")).toBeNull();
  });

  test("theNewVersionShowsTheEightHeadings", async () => {
    open("new");
    await screen.findByRole("table");
    const headings = screen.getAllByRole("columnheader").map((h) => h.textContent?.replace(/[↑↓]/g, "").trim());
    expect(headings).toEqual([
      "Rower", "Group", "Side", "Predicted 2k", "Change · 4 wks (s/500m)", "Attendance · 4 wks", "Erg km · 4 wks", "Answered next week",
    ]);
    expect(screen.getByRole("link", { name: "Squads" })).toHaveAttribute("href", "/club#squads");
  });

  test("cellsShowTheNumbersAndTheDashesForACox", async () => {
    open("new");
    const annRow = (await screen.findByRole("link", { name: "Ann Archer" })).closest("tr") as HTMLElement;
    const cells = within(annRow).getAllByRole("cell").map((c) => c.textContent);
    expect(cells).toEqual(["Novice women", "Stroke", "7:01.0", "−1.0 s", "80% · 4 of 5", "52 km", "Yes"]);
    const benRow = screen.getByRole("link", { name: "Ben Brook" }).closest("tr") as HTMLElement;
    const benCells = within(benRow).getAllByRole("cell").map((c) => c.textContent);
    expect(benCells).toEqual(["Senior men", "Cox", "—", "—", "No sessions yet", "No erg posts yet", "—"]);
  });

  test("wordsInACellMayWrapButFiguresStayOnOneLine", async () => {
    open("new");
    const annRow = (await screen.findByRole("link", { name: "Ann Archer" })).closest("tr") as HTMLElement;
    const wraps = within(annRow).getAllByRole("cell").map((c) => c.classList.contains("rt-words"));
    expect(wraps).toEqual([true, false, false, false, false, false, false]);
    const benRow = screen.getByRole("link", { name: "Ben Brook" }).closest("tr") as HTMLElement;
    const benWraps = within(benRow).getAllByRole("cell").map((c) => c.classList.contains("rt-words"));
    expect(benWraps).toEqual([true, false, false, false, true, true, false]);
  });

  test("clickingARowOpensThatRowerInThePanelAndMarksIt", async () => {
    open("new");
    fireEvent.click(await screen.findByRole("link", { name: "Ann Archer" }));
    expect(screen.getByTestId("where").textContent).toBe("/rowers/ann");
    expect(await screen.findByText("Rower page for Ann Archer")).toBeInTheDocument();
    const row = screen.getByRole("link", { name: "Ann Archer" }).closest("tr");
    expect(row).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("link", { name: "Ben Brook" }).closest("tr")).not.toHaveAttribute("aria-current");
  });

  test("clickingAHeadingSortsAndClickingItAgainFlipsIt", async () => {
    open("new");
    await screen.findByRole("table");
    const th = (name: string) => screen.getByRole("columnheader", { name: new RegExp(name) });
    // It opens by name, A to Z; the other headings carry no aria-sort.
    expect(th("Rower")).toHaveAttribute("aria-sort", "ascending");
    expect(th("Group")).not.toHaveAttribute("aria-sort");
    expect(rowNames()).toEqual(["Ann Archer", "Ben Brook"]);
    fireEvent.click(within(th("Rower")).getByRole("button"));
    expect(th("Rower")).toHaveAttribute("aria-sort", "descending");
    expect(rowNames()).toEqual(["Ben Brook", "Ann Archer"]);
    // Attendance starts with the biggest.
    fireEvent.click(within(th("Attendance")).getByRole("button"));
    expect(th("Attendance")).toHaveAttribute("aria-sort", "descending");
    expect(th("Rower")).not.toHaveAttribute("aria-sort");
  });

  test("theSquadFilterNarrowsTheTable", async () => {
    open("new");
    await screen.findByRole("table");
    fireEvent.click(screen.getByRole("button", { name: /^Squad: / }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Seniors" }));
    await waitFor(() => expect(rowNames()).toEqual(["Ben Brook"]));
  });

  test("theSquadFilterIsInTheAddressAndKeepsOtherParams", async () => {
    open("new", "/rowers?foo=1");
    await screen.findByRole("table");
    fireEvent.click(screen.getByRole("button", { name: /^Squad: / }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Novices" }));
    expect(screen.getByTestId("where")).toHaveTextContent("/rowers?foo=1&squad=q1");
    await waitFor(() => expect(rowNames()).toEqual(["Ann Archer"]));
  });

  test("aPickedSquadSurvivesOpeningARowerFromTheTable", async () => {
    open("new", "/rowers?squad=q1");
    await screen.findByRole("table");
    await waitFor(() => expect(rowNames()).toEqual(["Ann Archer"]));
    fireEvent.click(screen.getByRole("link", { name: "Ann Archer" }));
    expect(screen.getByTestId("where")).toHaveTextContent("/rowers/ann?squad=q1");
    expect(await screen.findByText("Rower page for Ann Archer")).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Squad: Novices" })).toBeInTheDocument();
  });

  test("anAddressWithASquadOpensFilteredAndASquadThatIsGoneReadsAsAll", async () => {
    open("new", "/rowers?squad=q2");
    await screen.findByRole("table");
    await waitFor(() => expect(rowNames()).toEqual(["Ben Brook"]));
    cleanup();
    open("new", "/rowers?squad=gone");
    await screen.findByRole("table");
    expect(rowNames()).toHaveLength(2);
  });

  test("coachMeNarrowsToMySquadsAndWithNoLinksShowsEveryoneAndThePrompt", async () => {
    team.loadSquadCoaches.mockResolvedValue(new Map([["q1", ["u-sam"]], ["q2", ["u-me"]]]));
    open("new", "/rowers?coach=me");
    await screen.findByRole("table");
    await waitFor(() => expect(rowNames()).toEqual(["Ben Brook"]));
    cleanup();
    team.loadSquadCoaches.mockResolvedValue(new Map());
    open("new", "/rowers?coach=me");
    await screen.findByRole("table");
    expect(await screen.findByRole("link", { name: "Club → Squads" })).toHaveAttribute("href", "/club#squads");
    expect(rowNames()).toHaveLength(2);
  });

  test("aNamedCoachNarrowsToThatCoachsSquads", async () => {
    team.loadSquadCoaches.mockResolvedValue(new Map([["q1", ["u-sam"]], ["q2", ["u-me"]]]));
    open("new", "/rowers");
    await screen.findByRole("table");
    fireEvent.click(screen.getByRole("button", { name: /^Coach: / }));
    fireEvent.click(await screen.findByRole("menuitemradio", { name: "Sam" }));
    await waitFor(() => expect(rowNames()).toEqual(["Ann Archer"]));
  });

  test("anAddressForARowerOpensThePanelOnLoad", async () => {
    open("new", "/rowers/ann");
    expect(await screen.findByText("Rower page for Ann Archer")).toBeInTheDocument();
  });

  const cellsOf = (name: string) => within(screen.getByRole("link", { name }).closest("tr") as HTMLElement).getAllByRole("cell").map((c) => c.textContent);

  test("aNonCoxWithNoErgPostsSaysNoErgPostsInPredictedAndChange", async () => {
    open("new", "/rowers", { benSide: "bow" });
    await screen.findByRole("table");
    const cells = cellsOf("Ben Brook");
    expect(cells.slice(2, 4)).toEqual(["No erg posts yet", "No erg posts yet"]);
  });

  test("aRowerWithPostsButNoPredictionSaysNotRecorded", async () => {
    open("new", "/rowers", { runnerOverride: async () => new Map() });
    await screen.findByRole("table");
    expect(cellsOf("Ann Archer").slice(2, 4)).toEqual(["Not recorded", "Not recorded"]);
  });

  test("whenNextWeekCannotBeReadTheAnsweredCellsSayNotLoaded", async () => {
    open("new", "/rowers", { nextWeekFails: true });
    await screen.findByRole("table");
    expect(cellsOf("Ann Archer")[6]).toBe("Not loaded");
    expect(cellsOf("Ben Brook")[6]).toBe("Not loaded");
  });

  test("clickingAnywhereOnARowOpensThatRower", async () => {
    open("new");
    const cell = within((await screen.findByRole("link", { name: "Ben Brook" })).closest("tr") as HTMLElement).getAllByRole("cell")[0];
    fireEvent.click(cell);
    expect(screen.getByTestId("where").textContent).toBe("/rowers/ben");
  });

  test("aRowerInTheAddressWhoIsNotInTheRosterSaysSo", async () => {
    open("new", "/rowers/nobody");
    expect(await screen.findByText("That rower isn’t in your club.")).toBeInTheDocument();
  });

  test("pageHasOnePrimaryAction", async () => {
    open("new");
    await screen.findByRole("table");
    // Rowers has no main action: the header's Squads link and everything else is quiet.
    expect(document.querySelectorAll(".d-primary")).toHaveLength(0);
    expect(screen.getByRole("link", { name: "Squads" })).toHaveClass("cal-head-button");
    expect(document.querySelectorAll(".cal-head")).toHaveLength(1);
  });

  test("everySortableHeadingIsAButtonAndTheSortIsAnnounced", async () => {
    open("new");
    await screen.findByRole("table");
    const headers = screen.getAllByRole("columnheader");
    for (const th of headers) expect(within(th).getByRole("button")).toBeInTheDocument();
    expect(headers[0]).toHaveAttribute("aria-sort", "ascending");
    fireEvent.click(within(headers[0]).getByRole("button"));
    expect(screen.getAllByRole("columnheader")[0]).toHaveAttribute("aria-sort", "descending");
    expect(screen.getAllByRole("columnheader").filter((h) => h.hasAttribute("aria-sort"))).toHaveLength(1);
  });

  test("everyColumnHasAClassSoNarrowListsCanDropTheLowestValueOnesAndCellsCarryTheirFullText", async () => {
    open("new");
    await screen.findByRole("table");
    const classes = screen.getAllByRole("columnheader").map((h) => [...h.classList].find((c) => c.startsWith("rt-col-")));
    expect(classes).toEqual(["rt-col-name", "rt-col-group", "rt-col-side", "rt-col-predicted2k", "rt-col-change", "rt-col-attendance", "rt-col-ergKm", "rt-col-answered"]);
    const row = within(screen.getByRole("link", { name: "Ann Archer" }).closest("tr") as HTMLElement);
    expect(row.getByRole("link", { name: "Ann Archer" })).toHaveAttribute("title", "Ann Archer");
    for (const td of row.getAllByRole("cell")) {
      expect(td).toHaveAttribute("title", td.textContent ?? "");
      expect([...td.classList].some((c) => c.startsWith("rt-col-"))).toBe(true);
    }
  });
});
