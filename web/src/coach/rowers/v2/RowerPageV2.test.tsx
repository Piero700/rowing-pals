import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { createMemoryRouter, RouterProvider, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { makeRower } from "../makeRower";
import { ASOF, ann, ben, prediction, predictions, rosterData } from "../rowersFixtures";
import { RowerPageV2 } from "./RowerPageV2";
import { DEFAULT_RULES } from "../../safety/safetyRules";

vi.mock("../../../lib/supabase", () => ({ getSupabase: () => ({}) }));
const athleteDetails = vi.fn();
const rowerPosts = vi.fn();
const rowerTests = vi.fn();
const clubTests = vi.fn();
const coachEnteredBests = vi.fn();
vi.mock("../rowersService", () => ({
  athleteDetails: (...a: unknown[]) => athleteDetails(...a),
  rowerPosts: (...a: unknown[]) => rowerPosts(...a),
  rowerTests: (...a: unknown[]) => rowerTests(...a),
  clubTests: (...a: unknown[]) => clubTests(...a),
  coachEnteredBests: (...a: unknown[]) => coachEnteredBests(...a),
  coachDeleteDeclaredBest: async () => undefined,
}));
const typed = vi.fn();
const notes = vi.hoisted(() => ({ loadNotesAbout: vi.fn(), addRowerNote: vi.fn(), updateRowerNote: vi.fn(), deleteRowerNote: vi.fn() }));
vi.mock("../../session/sessionService", () => notes);
vi.mock("../enteredTests", async (actual) => ({ ...(await actual<object>()), enteredTests: (...a: unknown[]) => typed(...a) }));
vi.mock("../../safety/RowerSafetyTab", () => ({
  RowerSafetyTab: (p: { rowerId: string; category: string }) => <p data-testid="safety-tab">{`${p.rowerId}:${p.category}`}</p>,
}));
vi.mock("../../workouts/useSessionList", () => ({
  useSessionList: () => ({ data: { today: "2026-10-07", ergs: [], gyms: [], rowers: [], squads: [] }, error: null, retry: () => {} }),
}));

const high = () => ({ ...prediction(), confidenceScore: "High", anchor: null }) as ReturnType<typeof prediction>;

function Where() {
  const l = useLocation();
  return <p data-testid="where">{l.pathname}</p>;
}

const team = { ready: true, myId: "u-me", canManage: false, people: new Map([["u-me", "Me Coach"], ["u-sam", "Sam Hart"]]) };

function show(path: string, element: JSX.Element) {
  const router = createMemoryRouter([{ path: "/rowers/*", element: <><Where />{element}</> }, { path: "*", element: <Where /> }], { initialEntries: [path] });
  return render(<RouterProvider router={router} />);
}

function open(path: string, p = high(), who = team) {
  const data = rosterData();
  const card = makeRower(data, predictions({ [ann]: p, [ben]: null }), ann, ASOF, "monday");
  return show(path, <RowerPageV2 rower={card} data={data} startsOn="monday" asOf={ASOF} clubId="c-1" team={who} attended={{ period: "4 wks", count: { attended: 3, set: 4 } as never }} />);
}

beforeEach(() => {
  for (const f of Object.values(notes)) f.mockReset().mockResolvedValue(undefined);
  notes.loadNotesAbout.mockResolvedValue([]);
  athleteDetails.mockReset().mockResolvedValue({ [ann]: { birthDate: new Date(2004, 5, 1), weightKg: 74 } });
  rowerPosts.mockReset().mockResolvedValue([{ sessionId: "p1", photoUrl: null }]);
  rowerTests.mockReset().mockResolvedValue([]);
  typed.mockReset().mockResolvedValue([]);
  clubTests.mockReset().mockResolvedValue([]);
  coachEnteredBests.mockReset().mockResolvedValue([]);
});
afterEach(() => {
  cleanup();
  localStorage.clear();
});

const tabs = () => within(screen.getByRole("navigation", { name: "Rower sections" }));

describe("RowerPageV2", () => {
  test("theTabsAreFourLinksAndTheActiveOneIsTheCurrentPage", async () => {
    open("/rowers/ann");
    const nav = tabs();
    expect(nav.getAllByRole("link").map((a) => [a.textContent, a.getAttribute("href")])).toEqual([
      ["Overview", "/rowers/ann"], ["Training", "/rowers/ann/training"], ["Tests", "/rowers/ann/tests"], ["Notes", "/rowers/ann/notes"],
    ]);
    expect(nav.getByRole("link", { name: "Overview" })).toHaveAttribute("aria-current", "page");
    expect(nav.getByRole("link", { name: "Tests" })).not.toHaveAttribute("aria-current");
    expect(screen.queryByRole("tablist")).toBeNull();
  });

  test("theTabLinksKeepThePickedSquadAndVersion", async () => {
    open("/rowers/ann/tests?squad=q1&coach=me&session=x");
    expect(tabs().getByRole("link", { name: "Training" })).toHaveAttribute("href", "/rowers/ann/training?coach=me&squad=q1");
  });

  test("anAddressForTheTestsTabOpensOnTests", async () => {
    open("/rowers/ann/tests");
    expect(tabs().getByRole("link", { name: "Tests" })).toHaveAttribute("aria-current", "page");
    expect(await screen.findByRole("link", { name: "Add a test score" })).toBeInTheDocument();
  });

  test("clickingATabChangesTheAddress", async () => {
    open("/rowers/ann");
    fireEvent.click(tabs().getByRole("link", { name: "Training" }));
    expect(screen.getByTestId("where").textContent).toBe("/rowers/ann/training");
    expect(tabs().getByRole("link", { name: "Training" })).toHaveAttribute("aria-current", "page");
    expect(await screen.findByText("Weekly volume · 8 weeks")).toBeInTheDocument();
    expect(screen.getByText("Zone mix · last 4 weeks")).toBeInTheDocument();
    expect(screen.getByText("Effort trend")).toBeInTheDocument();
    expect(screen.getByText("Posts")).toBeInTheDocument();
  });

  test("theTrainingTabShowsItsChartsAtOnceAndOnlyPostsWaitToLoad", async () => {
    rowerPosts.mockReset().mockReturnValue(new Promise(() => {}));
    open("/rowers/ann/training");
    expect(screen.getByText("Weekly volume · 8 weeks")).toBeInTheDocument();
    expect(screen.getByText("Loading posts…")).toBeInTheDocument();
    expect(screen.queryByText("Loading…")).toBeNull();
  });

  test("anUnknownTabGoesToOverview", async () => {
    open("/rowers/ann/bogus");
    await waitFor(() => expect(screen.getByTestId("where").textContent).toBe("/rowers/ann"));
    expect(tabs().getByRole("link", { name: "Overview" })).toHaveAttribute("aria-current", "page");
  });

  test("overviewShowsTheAttendanceAndWhatThePredictionIsMadeFrom", async () => {
    open("/rowers/ann");
    expect(await screen.findByText("3 of 4 · 75%")).toBeInTheDocument();
    expect(screen.getByText("From 2 pieces, 29 Sep–6 Oct · High confidence")).toBeInTheDocument();
    expect(screen.queryByText("Weekly volume · 8 weeks")).toBeNull();
  });

  test("theExplainerOpensToThePiecesEachLinkingToItsPost", async () => {
    open("/rowers/ann");
    const button = await screen.findByRole("button", { name: /From 2 pieces/ });
    expect(button).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    const list = screen.getByRole("list", { name: "Pieces behind the prediction" });
    const links = within(list).getAllByRole("link");
    expect(links.map((a) => a.getAttribute("href"))).toEqual(["/rowers/ann/post/s2", "/rowers/ann/post/s1"]);
    expect(links[1]).toHaveTextContent("6 Oct");
    expect(links[1]).toHaveTextContent("10,000 m");
    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "false");
  });

  test("aPieceWithoutAPostIsShownUnlinked", async () => {
    const data = rosterData();
    data.sessions = [];
    data.declaredBests = [{ id: "d1", user_id: ann, distance_m: 2000, time_ms: 425_000, set_on: "2026-10-01" }];
    const card = makeRower(data, predictions({ [ann]: high(), [ben]: null }), ann, ASOF, "monday");
    show("/rowers/ann", <RowerPageV2 rower={card} data={data} startsOn="monday" asOf={ASOF} clubId="c-1" team={team} attended={null} />);
    fireEvent.click(await screen.findByRole("button", { name: /From 1 piece, 1 Oct/ }));
    const list = screen.getByRole("list", { name: "Pieces behind the prediction" });
    expect(within(list).getByRole("link")).toHaveAttribute("href", "/rowers/ann/tests");
  });

  test("notesLinksToTheirLineInSessionsAndResults", async () => {
    open("/rowers/ann/notes");
    expect(await screen.findByRole("link", { name: "Open in Sessions & results" })).toHaveAttribute("href", "/workouts?rower=ann");
  });

  const note = (id: string, authorId: string, text: string, createdAt: Date, practiceId: string | null = null) =>
    ({ id, rowerId: ann, authorId, text, createdAt, source: { practiceId, workoutId: null } });

  test("notesShowNewestFirstWithWhoWroteThemAndOnlyYourOwnCanBeChanged", async () => {
    notes.loadNotesAbout.mockResolvedValue([
      note("n2", "u-me", "Rushing the slide", new Date(2026, 9, 6, 9)), note("n1", "u-sam", "Good catch", new Date(2026, 9, 1, 9), "pr-1"),
    ]);
    open("/rowers/ann/notes");
    expect(await screen.findByText("Rushing the slide")).toBeInTheDocument();
    const items = [...document.querySelectorAll(".ss-note-item")].map((li) => li.textContent);
    expect(items[0]).toMatch(/^You · Tue 6 Oct.*Rushing the slideEditDelete$/);
    expect(items[1]).toMatch(/^Sam Hart · Thu 1 Oct.*From a sessionGood catch$/);
    expect(screen.getByRole("link", { name: "From a session" }).getAttribute("href")).toContain("/session/pr-1");
  });

  test("aScoreAddedOrDeletedIsReadAgainWithoutLosingThePage", async () => {
    const data = rosterData();
    const card = makeRower(data, predictions({ [ann]: high(), [ben]: null }), ann, ASOF, "monday");
    let bump = () => {};
    function Host() {
      const [version, setVersion] = useState(0);
      bump = () => setVersion((n) => n + 1);
      return <RowerPageV2 rower={card} data={data} startsOn="monday" asOf={ASOF} clubId="c-1" team={team} attended={null} scoresVersion={version} />;
    }
    show("/rowers/ann/tests", <Host />);
    const add = await screen.findByRole("link", { name: "Add a test score" });
    expect(coachEnteredBests).toHaveBeenCalledTimes(1);
    act(() => bump());
    await waitFor(() => expect(coachEnteredBests).toHaveBeenCalledTimes(2));
    expect(screen.getByRole("link", { name: "Add a test score" })).toBe(add);
  });

  test("aPredictionThatCouldNotBeWorkedOutIsNotLoadedRatherThanNone", async () => {
    const data = rosterData();
    const card = makeRower(data, predictions({ [ann]: null, [ben]: null }), ann, ASOF, "monday");
    show("/rowers/ann", <RowerPageV2 rower={card} data={data} startsOn="monday" asOf={ASOF} clubId="c-1" team={team} attended={null} predictionsFailed />);
    expect(await screen.findAllByText("Not loaded")).toHaveLength(2);
    expect(screen.queryByText("No prediction yet")).toBeNull();
  });

  test("aNoteIsSavedAndTheListReadAgain", async () => {
    open("/rowers/ann/notes");
    const box = await screen.findByLabelText("Add a note");
    expect(screen.getByRole("button", { name: "Save note" })).toBeDisabled();
    fireEvent.change(box, { target: { value: "Sit taller" } });
    fireEvent.click(screen.getByRole("button", { name: "Save note" }));
    await waitFor(() => expect(box).toHaveValue(""));
    expect(notes.addRowerNote).toHaveBeenCalledWith(expect.anything(), ann, "Sit taller", { practiceId: null, workoutId: null });
    expect(notes.loadNotesAbout).toHaveBeenCalledTimes(2);
  });

  test("aNoteThatWontSaveKeepsItsWords", async () => {
    notes.addRowerNote.mockRejectedValue(new Error("offline"));
    open("/rowers/ann/notes");
    const box = await screen.findByLabelText("Add a note");
    fireEvent.change(box, { target: { value: "Sit taller" } });
    fireEvent.click(screen.getByRole("button", { name: "Save note" }));
    expect(await screen.findByText("Couldn’t save the note. offline")).toBeInTheDocument();
    expect(box).toHaveValue("Sit taller");
  });

  test("aCoachSeesNoNotesAboutThemself", async () => {
    notes.loadNotesAbout.mockResolvedValue([note("n1", "u-sam", "Good catch", new Date(2026, 9, 1, 9))]);
    open("/rowers/ann/notes", high(), { ...team, myId: ann });
    expect(await screen.findByText("Only other coaches can read notes about you.")).toBeInTheDocument();
    expect(await screen.findByText("No scores yet.")).toBeInTheDocument();
    expect(screen.queryByText("Good catch")).toBeNull();
    expect(screen.queryByLabelText("Add a note")).toBeNull();
  });

  test("notesThatWontLoadSaySoAndTryAgain", async () => {
    notes.loadNotesAbout.mockRejectedValueOnce(new Error("offline")).mockResolvedValue([note("n1", "u-sam", "Good catch", new Date(2026, 9, 1, 9))]);
    open("/rowers/ann/notes");
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Good catch")).toBeInTheDocument();
  });

  test("aSlowerTypedTimeIsTheirLatestTestWithoutThePBMark", async () => {
    rowerTests.mockResolvedValue([{ user_id: ann, distance_key: "2k", distance_m: 2000, time_ms: 395_000, split_ms: 98_750, set_at: "2026-09-01T09:00:00" }]);
    typed.mockResolvedValue([{ id: "e", userId: ann, key: "2k", distanceM: 2000, timeMs: 400_000, setOn: "2026-10-01", createdAt: "2026-10-01T10:00:00Z", workoutId: "w" }]);
    open("/rowers/ann/tests");
    const line = await screen.findByRole("link", { name: "2k, PB history" });
    expect(line).toHaveTextContent("6:40.0");
    expect(line).toHaveTextContent("Entered");
    expect(line.querySelector(".rp-pb")).toBeNull();
  });

  describe("the Safety tab (decision 137)", () => {
    const safety = { access: { canManage: true, isAdmin: false }, rules: DEFAULT_RULES, details: new Map(), owed: null };
    const openWith = (path: string, withSafety: boolean, loading = false) => {
      const data = rosterData();
      const card = makeRower(data, predictions({ [ann]: high(), [ben]: null }), ann, ASOF, "monday");
      return show(path, <RowerPageV2 rower={card} data={data} startsOn="monday" asOf={ASOF} clubId="c-1" team={team} attended={null} safety={withSafety ? safety : null} safetyLoading={loading} />);
    };

    test("whileSafetyIsBeingReadItsAddressWaits", async () => {
      openWith("/rowers/ann/safety", false, true);
      expect(screen.getByTestId("where")).toHaveTextContent("/rowers/ann/safety");
      expect(screen.getAllByText("Loading…").length).toBeGreaterThan(0);
    });

    test("itIsTheLastTabOnceTheDatabaseHasSafety", async () => {
      openWith("/rowers/ann/safety", true);
      expect(tabs().getAllByRole("link").map((a) => a.textContent)).toEqual(["Overview", "Training", "Tests", "Notes", "Safety"]);
      expect(tabs().getByRole("link", { name: "Safety" })).toHaveAttribute("aria-current", "page");
      expect(await screen.findByTestId("safety-tab")).toHaveTextContent("ann:novice");
    });

    test("withoutItTheTabIsNotThereAndItsAddressGoesToOverview", async () => {
      openWith("/rowers/ann/safety", false);
      await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent(/^\/rowers\/ann$/));
      expect(tabs().queryByRole("link", { name: "Safety" })).toBeNull();
    });
  });
});
