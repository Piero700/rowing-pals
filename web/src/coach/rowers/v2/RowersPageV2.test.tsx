import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import type { PredictionRunner } from "../../predictions/usePredictions";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { SquadPredictions } from "../../predictions/computePredictions";
import { downloadText } from "../../shared/downloadText";
import { ASOF, ann, ben, prediction, rosterData } from "../rowersFixtures";
import { RowersPageV2 } from "./RowersPageV2";
import { DEFAULT_RULES, emptyDetails } from "../../safety/safetyRules";

vi.mock("../../shared/downloadText", () => ({ downloadText: vi.fn() }));
vi.mock("../../shell/useWide", () => ({ useWide: () => true }));
vi.mock("../../../lib/supabase", () => ({ getSupabase: () => ({}) }));
const loadCompare = vi.fn();
vi.mock("../../compare/compareService", () => ({ loadCompare: (...a: unknown[]) => loadCompare(...a), compareTerms: async () => [] }));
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
vi.mock("../../shared/useUnsavedGuard", () => ({ useUnsavedGuard: () => {} }));
// Safety (decision 137): hidden unless a test says otherwise, as before the migration has run.
const clubSafety = vi.hoisted(() => ({ state: { safety: null, hidden: true, error: null, reload: () => {} } as Record<string, unknown> }));
vi.mock("../../safety/useClubSafety", () => ({ useClubSafety: () => clubSafety.state }));
vi.mock("./RowerPageV2", () => ({
  RowerPageV2: ({ rower, onScoresChanged, scoresVersion }: { rower: { displayName: string }; onScoresChanged: () => Promise<void>; scoresVersion: number }) => (
    <>
      <p>{`Rower page for ${rower.displayName}`}</p>
      <button type="button" onClick={() => void onScoresChanged()}>{`Scores ${scoresVersion}`}</button>
    </>
  ),
}));

// Ann: predicted 7:01 now, 7:05 four weeks ago (−1.0 s/500m); Ben is the cox.
const shown = (seconds: number) => ({ ...prediction(seconds), confidenceScore: "High" }) as ReturnType<typeof prediction>;
const answers: SquadPredictions = new Map([[ann, new Map([["2026-09-10", shown(425)], ["2026-09-23", shown(423)], ["2026-10-07", shown(421)]])]]);
const runner = async () => answers;

function Where() {
  const l = useLocation();
  return <p data-testid="where">{l.pathname + l.search}</p>;
}

function open(
  path = "/rowers",
  o: { benSide?: string; runnerOverride?: PredictionRunner; nextWeekFails?: boolean } = {},
) {
  const data = rosterData();
  loadCompare.mockResolvedValue({
    data, readsError: null,
    members: [
      { id: ann, displayName: "Ann Archer", side: "stroke", gender: "F", category: "novice" },
      { id: ben, displayName: "Ben Brook", side: o.benSide ?? "cox", gender: "M", category: "senior" },
    ],
    // Five registers in the period; Ann was there for four.
    reads: {
      practices: [1, 2, 3, 4, 5].map((n) => ({ id: `r${n}`, cancelled: false, startsAt: new Date(2026, 8, 10 + n, 7) })),
      marks: [1, 2, 3, 4, 5].map((n) => ({ practiceId: `r${n}`, userId: ann, mark: n === 5 ? "absent" : "present", setBy: null, setAt: new Date(2026, 8, 20) })),
    },
  });
  loadRosterData.mockResolvedValue(data);
  const practiceA = { id: "p1", cancelled: false, startsAt: new Date(2026, 9, 12, 7) };
  if (o.nextWeekFails) loadNextWeek.mockRejectedValue(new Error("down"));
  else loadNextWeek.mockResolvedValue({
    practices: [practiceA], audiences: { p1: new Set([ann]) }, responses: { p1: [{ userId: ann, answer: "available" }] },
  });
  render(
    <MemoryRouter initialEntries={[path]}>
      <Where />
      <Routes>
        <Route path="/rowers/*" element={<RowersPageV2 clubId="c-1" clubName="Riverside BC" now={ASOF} runner={o.runnerOverride ?? runner} />} />
      </Routes>
    </MemoryRouter>,
  );
}

const rowNames = () => within(screen.getAllByRole("table")[0]).getAllByRole("row").slice(1).map((r) => within(r).getAllByRole("link")[0].textContent);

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
  clubSafety.state = { safety: null, hidden: true, error: null, reload: () => {} };
});
afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("RowersPageV2", () => {
  const settle = () => waitFor(() => expect(screen.queryByText("Working out predictions…")).toBeNull());
  const cellsOf = (name: string) => within(screen.getByRole("link", { name }).closest("tr") as HTMLElement).getAllByRole("cell").slice(1).map((c) => c.textContent);

  test("everyHeadingThatCoversAPeriodSaysWhich", async () => {
    open();
    await screen.findByRole("link", { name: "Ann Archer" });
    const headings = within(screen.getAllByRole("table")[0]).getAllByRole("columnheader").map((h) => h.textContent?.replace(/[↑↓]/g, "").trim());
    expect(headings).toEqual([
      "Compare", "Rower", "Side", "2k now", "2k · 8 wks", "2k trend · 4 wks (s/500m)", "Attended · 4 wks", "Erg km · 4 wks", "Answered · next week",
    ]);
    expect(screen.getByRole("link", { name: "Squads" })).toHaveAttribute("href", "/club#squads");
  });

  test("cellsShowTheNumbersAndTheDashesForACox", async () => {
    open();
    await screen.findByRole("link", { name: "Ann Archer" });
    await settle();
    const ann1 = cellsOf("Ann Archer");
    expect(ann1[0]).toBe("Stroke side");
    expect(ann1[1]).toMatch(/^7:01 ±\d+s$/);
    expect(ann1.slice(2)).toEqual(["From 7:03 to 7:01", "−1.0 s", "4 of 5 · 80%", "52 km", "1 of 1"]);
    expect(cellsOf("Ben Brook")).toEqual(["Cox", "—", "—", "—", "No sessions yet", "5 km", "—"]);
    expect(screen.getByTitle("Novice women")).toHaveTextContent("NW");
  });

  test("theTableShowsStraightAwayWhilePredictionsAreWorkedOut", async () => {
    open("/rowers", { runnerOverride: () => new Promise(() => {}) });
    await screen.findByRole("link", { name: "Ann Archer" });
    expect(cellsOf("Ann Archer").slice(1, 4)).toEqual(["…", "…", "…"]);
    expect(cellsOf("Ann Archer")[4]).toBe("4 of 5 · 80%");
    expect(screen.getByRole("button", { name: "Export CSV" })).toBeDisabled();
  });

  test("predictionsThatFailSayNotLoadedNeverThatNothingWasRecorded", async () => {
    open("/rowers", { runnerOverride: async () => { throw new Error("stopped"); } });
    expect(await screen.findByText("Predictions couldn’t be worked out. stopped")).toBeInTheDocument();
    expect(cellsOf("Ann Archer").slice(1, 4)).toEqual(["Not loaded", "Not loaded", "Not loaded"]);
    expect(screen.queryByText(/Nobody here has a predicted 2k/)).toBeNull();
    expect(screen.getByRole("button", { name: "Export CSV" })).toBeDisabled();
  });

  test("tickingARowerOffersToCrewAndMessageThem", async () => {
    open();
    fireEvent.click(await screen.findByRole("checkbox", { name: "Compare Ann Archer" }));
    expect(screen.getByTestId("where").textContent).toBe("/rowers");
    const panel = within(screen.getByRole("region", { name: "Compare rowers" }));
    expect(panel.getByRole("link", { name: "Crew a boat with 1 ticked" }).getAttribute("href")).toContain("ann");
    expect(panel.getByRole("link", { name: "Message them" })).toBeInTheDocument();
    fireEvent.click(panel.getByRole("button", { name: "Clear" }));
    expect(screen.getByRole("checkbox", { name: "Compare Ann Archer" })).not.toBeChecked();
  });

  test("anAddressWithARowerToCompareTicksThem", async () => {
    open("/rowers?with=ann");
    expect(await screen.findByRole("checkbox", { name: "Compare Ann Archer" })).toBeChecked();
  });

  test("clearingAComparedRowerIsForGood", async () => {
    open("/rowers?with=ann&squad=q1");
    expect(await screen.findByRole("checkbox", { name: "Compare Ann Archer" })).toBeChecked();
    expect(screen.getByTestId("where").textContent).toBe("/rowers?squad=q1");
    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(screen.getByRole("checkbox", { name: "Compare Ann Archer" })).not.toBeChecked();
  });

  test("aChangedScoreTellsTheOpenRowersPageToReadAgain", async () => {
    open("/rowers/ann");
    fireEvent.click(await screen.findByRole("button", { name: "Scores 0" }));
    expect(await screen.findByRole("button", { name: "Scores 1" })).toBeInTheDocument();
    await waitFor(() => expect(loadCompare).toHaveBeenCalledTimes(2));
  });

  test("hidingTheTrendColumnClosesItsBreakdown", async () => {
    open();
    fireEvent.click(await screen.findByRole("button", { name: /Ann.*2k/ }));
    expect(screen.getByText(/Where Ann’s 2k trend came from/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Columns" }));
    fireEvent.click(screen.getByRole("menuitemcheckbox", { name: "2k trend" }));
    expect(screen.queryByText(/Where Ann’s 2k trend came from/)).toBeNull();
  });

  test("withNobodyTickedTheChartDrawsTheFirstRowerWithALine", async () => {
    open();
    await screen.findByRole("link", { name: "Ann Archer" });
    expect(await screen.findByRole("heading", { name: "Predicted 2k · Ann Archer · faster is up" })).toBeInTheDocument();
    expect(screen.getByTestId("line-end-ann")).toHaveTextContent("Ann 7:01");
  });

  test("theTrendOpensToWhereItCameFrom", async () => {
    open();
    const trend = await screen.findByRole("button", { name: /Ann Archer’s 2k trend/ });
    fireEvent.click(trend);
    expect(screen.getByText(/Where Ann’s 2k trend came from/)).toBeInTheDocument();
    expect(screen.getByTestId("where").textContent).toBe("/rowers");
  });

  test("aHiddenColumnIsLeftOutOfTheTableAndTheCsvAndRemembered", async () => {
    open();
    await screen.findByRole("link", { name: "Ann Archer" });
    await settle();
    fireEvent.click(screen.getByRole("button", { name: "Columns" }));
    fireEvent.click(screen.getByRole("menuitemcheckbox", { name: "Erg km" }));
    expect(screen.queryByRole("columnheader", { name: /Erg km/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Export CSV" }));
    const [name, text] = vi.mocked(downloadText).mock.calls[0];
    expect(name).toBe("rowers-2026-10-07.csv");
    expect(text).toContain("Ann Archer");
    expect(text).not.toContain("Erg km");
    cleanup();
    open();
    await screen.findByRole("link", { name: "Ann Archer" });
    expect(screen.queryByRole("columnheader", { name: /Erg km/ })).toBeNull();
  });

  test("theCategoryFilterPicksCoxesOut", async () => {
    open();
    await screen.findByRole("link", { name: "Ann Archer" });
    fireEvent.click(screen.getByRole("button", { name: /^Category: / }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Coxes" }));
    await waitFor(() => expect(rowNames()).toEqual(["Ben Brook"]));
    expect(screen.getByTestId("where")).toHaveTextContent("group=cox");
  });

  test("thisTermWithNoTermSaysWhereToAddOne", async () => {
    open();
    await screen.findByRole("link", { name: "Ann Archer" });
    fireEvent.click(screen.getByRole("button", { name: "This term" }));
    expect(await screen.findByRole("link", { name: "Club → Season" })).toBeInTheDocument();
  });

  test("clickingARowOpensThatRowerInThePanelAndMarksIt", async () => {
    open();
    fireEvent.click(await screen.findByRole("link", { name: "Ann Archer" }));
    expect(screen.getByTestId("where").textContent).toBe("/rowers/ann");
    expect(await screen.findByText("Rower page for Ann Archer")).toBeInTheDocument();
    const row = screen.getByRole("link", { name: "Ann Archer" }).closest("tr");
    expect(row).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("link", { name: "Ben Brook" }).closest("tr")).not.toHaveAttribute("aria-current");
  });

  test("clickingAHeadingSortsAndClickingItAgainFlipsIt", async () => {
    open();
    await screen.findByRole("link", { name: "Ben Brook" });
    const th = (name: string) => within(screen.getAllByRole("table")[0]).getByRole("columnheader", { name: new RegExp(name) });
    // It opens by name, A to Z; the other headings carry no aria-sort.
    expect(th("Rower")).toHaveAttribute("aria-sort", "ascending");
    expect(th("Side")).not.toHaveAttribute("aria-sort");
    expect(rowNames()).toEqual(["Ann Archer", "Ben Brook"]);
    fireEvent.click(within(th("Rower")).getByRole("button"));
    expect(th("Rower")).toHaveAttribute("aria-sort", "descending");
    expect(rowNames()).toEqual(["Ben Brook", "Ann Archer"]);
    // Attended starts with the biggest.
    fireEvent.click(within(th("Attended")).getByRole("button"));
    expect(th("Attended")).toHaveAttribute("aria-sort", "descending");
    expect(th("Rower")).not.toHaveAttribute("aria-sort");
  });

  test("theSquadFilterNarrowsTheTable", async () => {
    open();
    await screen.findByRole("link", { name: "Ben Brook" });
    fireEvent.click(screen.getByRole("button", { name: /^Squad: / }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Seniors" }));
    await waitFor(() => expect(rowNames()).toEqual(["Ben Brook"]));
  });

  test("theSquadFilterIsInTheAddressAndKeepsOtherParams", async () => {
    open("/rowers?foo=1");
    await screen.findByRole("link", { name: "Ben Brook" });
    fireEvent.click(screen.getByRole("button", { name: /^Squad: / }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Novices" }));
    expect(screen.getByTestId("where")).toHaveTextContent("/rowers?foo=1&squad=q1");
    await waitFor(() => expect(rowNames()).toEqual(["Ann Archer"]));
  });

  test("aPickedSquadSurvivesOpeningARowerFromTheTable", async () => {
    open("/rowers?squad=q1");
    await screen.findByRole("link", { name: "Ann Archer" });
    await waitFor(() => expect(rowNames()).toEqual(["Ann Archer"]));
    fireEvent.click(screen.getByRole("link", { name: "Ann Archer" }));
    expect(screen.getByTestId("where")).toHaveTextContent("/rowers/ann?squad=q1");
    expect(await screen.findByText("Rower page for Ann Archer")).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Squad: Novices" })).toBeInTheDocument();
  });

  test("anAddressWithASquadOpensFilteredAndASquadThatIsGoneReadsAsAll", async () => {
    open("/rowers?squad=q2");
    await screen.findByRole("link", { name: "Ben Brook" });
    await waitFor(() => expect(rowNames()).toEqual(["Ben Brook"]));
    cleanup();
    open("/rowers?squad=gone");
    await screen.findByRole("link", { name: "Ben Brook" });
    expect(rowNames()).toHaveLength(2);
  });

  test("coachMeNarrowsToMySquadsAndWithNoLinksShowsEveryoneAndThePrompt", async () => {
    team.loadSquadCoaches.mockResolvedValue(new Map([["q1", ["u-sam"]], ["q2", ["u-me"]]]));
    open("/rowers?coach=me");
    await screen.findByRole("link", { name: "Ben Brook" });
    await waitFor(() => expect(rowNames()).toEqual(["Ben Brook"]));
    cleanup();
    team.loadSquadCoaches.mockResolvedValue(new Map());
    open("/rowers?coach=me");
    await screen.findByRole("link", { name: "Ben Brook" });
    expect(await screen.findByRole("link", { name: "Club → Squads" })).toHaveAttribute("href", "/club#squads");
    expect(rowNames()).toHaveLength(2);
  });

  test("aNamedCoachNarrowsToThatCoachsSquads", async () => {
    team.loadSquadCoaches.mockResolvedValue(new Map([["q1", ["u-sam"]], ["q2", ["u-me"]]]));
    open("/rowers");
    await screen.findByRole("link", { name: "Ben Brook" });
    fireEvent.click(screen.getByRole("button", { name: /^Coach: / }));
    fireEvent.click(await screen.findByRole("menuitemradio", { name: "Sam" }));
    await waitFor(() => expect(rowNames()).toEqual(["Ann Archer"]));
  });

  test("anAddressForARowerOpensThePanelOnLoad", async () => {
    open("/rowers/ann");
    expect(await screen.findByText("Rower page for Ann Archer")).toBeInTheDocument();
  });

  test("aNonCoxWithNoErgPostsIsOfferedATestScore", async () => {
    open("/rowers", { benSide: "bow" });
    await screen.findByRole("link", { name: "Ben Brook" });
    await settle();
    expect(cellsOf("Ben Brook").slice(1, 4)).toEqual(["Add a test score", "—", "No erg posts yet"]);
  });

  test("withNoPredictionTheirLastTestShowsMarkedAsOne", async () => {
    open("/rowers", { runnerOverride: async () => new Map() });
    await screen.findByRole("link", { name: "Ben Brook" });
    await settle();
    expect(cellsOf("Ann Archer").slice(1, 4)).toEqual(["7:05.2Test", "—", "Not recorded"]);
  });

  test("whenNextWeekCannotBeReadTheAnsweredCellsSayNotLoaded", async () => {
    open("/rowers", { nextWeekFails: true });
    await screen.findByRole("link", { name: "Ben Brook" });
    expect(cellsOf("Ann Archer")[6]).toBe("Not loaded");
    expect(cellsOf("Ben Brook")[6]).toBe("Not loaded");
    await settle();
    // The file would leave them empty, as if nobody had been asked.
    expect(screen.getByRole("button", { name: "Export CSV" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(loadNextWeek).toHaveBeenCalledTimes(2));
  });

  test("clickingAnywhereOnARowOpensThatRower", async () => {
    open();
    const cell = within((await screen.findByRole("link", { name: "Ben Brook" })).closest("tr") as HTMLElement).getAllByRole("cell")[1];
    fireEvent.click(cell);
    expect(screen.getByTestId("where").textContent).toBe("/rowers/ben");
  });

  test("aRowerInTheAddressWhoIsNotInTheRosterSaysSo", async () => {
    open("/rowers/nobody");
    expect(await screen.findByText("That rower isn’t in your club.")).toBeInTheDocument();
  });

  test("pageHasOnePrimaryAction", async () => {
    open();
    await screen.findByRole("link", { name: "Ben Brook" });
    // With nobody ticked Rowers has no main action: the header's Squads link and everything else is quiet.
    expect(document.querySelectorAll(".d-primary")).toHaveLength(0);
    expect(screen.getByRole("link", { name: "Squads" })).toHaveClass("cal-head-button");
    expect(document.querySelectorAll(".cal-head")).toHaveLength(1);
  });

  test("everyHeadingButTheLineSortsAndOnlyOneSaysSo", async () => {
    open();
    await screen.findByRole("link", { name: "Ben Brook" });
    const headers = within(screen.getAllByRole("table")[0]).getAllByRole("columnheader").slice(1);
    expect(headers.map((th) => within(th).queryByRole("button") !== null)).toEqual([true, true, true, false, true, true, true, true]);
    expect(headers.filter((h) => h.hasAttribute("aria-sort"))).toHaveLength(1);
  });

  describe("safety (decision 137)", () => {
    const withSafety = (isAdmin: boolean) => {
      clubSafety.state = {
        hidden: false, error: null, reload: () => {},
        safety: {
          access: { canManage: true, isAdmin },
          rules: DEFAULT_RULES,
          // Ann (novice): swim test done, no capsize drill, no contact. Ben (senior): everything but his British Rowing number.
          details: new Map([
            [ann, { ...emptyDetails(ann), swimTestOn: "2026-09-14", medicalNotes: "Asthma" }],
            [ben, { ...emptyDetails(ben), swimTestOn: "2026-09-14", capsizeDrillOn: "2026-10-01", emergencyName: "Mum", emergencyPhone: "07700 900123" }],
          ]),
          owed: isAdmin ? new Map([[ann, 12000]]) : null,
        },
      };
    };
    const headings = () => within(screen.getAllByRole("table")[0]).getAllByRole("columnheader").map((h) => h.textContent?.replace(/[↑↓]/g, "").trim());

    test("theColumnsAreThereOnceTheDatabaseHasThemWithOwesOnlyForAdmins", async () => {
      withSafety(false);
      open();
      await screen.findByRole("link", { name: "Ann Archer" });
      expect(headings().slice(-4)).toEqual(["British Rowing no.", "Swim test", "Capsize drill", "Emergency contact"]);
      expect(cellsOf("Ann Archer").slice(-4)).toEqual(["Not needed yet", "Sep 2026", "Not done", "Missing"]);
      expect(cellsOf("Ben Brook").slice(-4)).toEqual(["Missing", "Sep 2026", "Oct 2026", "✓Added"]);
      expect(document.body.textContent).not.toContain("Asthma");
      cleanup();
      withSafety(true);
      open();
      await screen.findByRole("link", { name: "Ann Archer" });
      expect(headings().at(-1)).toBe("Owes");
      expect(cellsOf("Ann Archer").at(-1)).toBe("£120");
      expect(cellsOf("Ben Brook").at(-1)).toBe("—");
    });

    test("beforeTheMigrationNothingIsAdded", async () => {
      open();
      await screen.findByRole("link", { name: "Ann Archer" });
      expect(headings()).not.toContain("Swim test");
      expect(screen.queryByRole("button", { name: /Missing safety details/ })).toBeNull();
      expect(screen.queryByRole("button", { name: "Record a swim test…" })).toBeNull();
    });

    test("missingSafetyDetailsShowsWhoCantGoOnTheWaterYetAndRemindsThem", async () => {
      withSafety(false);
      // Ben has his British Rowing number: only Ann is missing anything.
      (clubSafety.state.safety as { details: Map<string, object> }).details.set(ben, {
        ...emptyDetails(ben), swimTestOn: "2026-09-14", capsizeDrillOn: "2026-10-01", emergencyName: "Mum", emergencyPhone: "1", brNumber: "AB1",
      });
      open();
      await screen.findByRole("link", { name: "Ann Archer" });
      const chip = screen.getByRole("button", { name: "Missing safety details · 1" });
      fireEvent.click(chip);
      await waitFor(() => expect(rowNames()).toEqual(["Ann Archer"]));
      expect(screen.getByTestId("where")).toHaveTextContent("missing=safety");
      const remind = screen.getByRole("link", { name: "Remind the 1" });
      const text = decodeURIComponent(remind.getAttribute("href")!.split("text=")[1]);
      expect(text).toBe("Hi Ann, can you add an emergency contact in Rowing Pals? rowingpals.com/go You still need a capsize drill before going on the water: ask your novice captain when the next one is.");
      fireEvent.click(screen.getByRole("button", { name: "Clear missing safety details" }));
      await waitFor(() => expect(rowNames()).toEqual(["Ann Archer", "Ben Brook"]));
      expect(screen.queryByRole("link", { name: /^Remind the/ })).toBeNull();
    });

    test("recordASwimTestOpensWithTheTickedRowers", async () => {
      withSafety(false);
      open();
      fireEvent.click(await screen.findByRole("checkbox", { name: "Compare Ben Brook" }));
      fireEvent.click(screen.getByRole("button", { name: "Record a swim test…" }));
      const dialog = screen.getByRole("dialog", { name: "Record a swim test" });
      expect(within(dialog).getByRole("checkbox", { name: /Ben Brook/ })).toBeChecked();
      expect(within(dialog).getByRole("checkbox", { name: /Ann Archer/ })).not.toBeChecked();
    });

    test("theCsvNeverHasMedicalNotes", async () => {
      withSafety(true);
      open();
      await screen.findByRole("link", { name: "Ann Archer" });
      await settle();
      fireEvent.click(screen.getByRole("button", { name: "Export CSV" }));
      const text = vi.mocked(downloadText).mock.calls.at(-1)![1] as string;
      expect(text).toContain("Swim test");
      expect(text).toContain("120.00");
      expect(text).not.toContain("Asthma");
      expect(text).not.toContain("07700");
    });
  });
});
