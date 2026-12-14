import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { VersionProvider } from "../../version/VersionContext";
import { makeRower } from "../makeRower";
import { RowerPage } from "../RowerPage";
import { ASOF, ann, ben, prediction, predictions, rosterData } from "../rowersFixtures";
import { RowerPageV2 } from "./RowerPageV2";

vi.mock("../../../lib/supabase", () => ({ getSupabase: () => ({}) }));
const athleteDetails = vi.fn();
const rowerPosts = vi.fn();
const rowerTests = vi.fn();
const clubTests = vi.fn();
const termMarks = vi.fn();
const coachEnteredBests = vi.fn();
vi.mock("../rowersService", () => ({
  athleteDetails: (...a: unknown[]) => athleteDetails(...a),
  rowerPosts: (...a: unknown[]) => rowerPosts(...a),
  rowerTests: (...a: unknown[]) => rowerTests(...a),
  clubTests: (...a: unknown[]) => clubTests(...a),
  termMarks: (...a: unknown[]) => termMarks(...a),
  coachEnteredBests: (...a: unknown[]) => coachEnteredBests(...a),
  coachDeleteDeclaredBest: async () => undefined,
}));
vi.mock("../../notepad/useNotebook", () => ({
  useNotebook: () => ({ loading: false, error: null, retry: () => {}, lines: () => [], fullNames: new Map(), squadNames: () => "" }),
}));

const high = () => ({ ...prediction(), confidenceScore: "High", anchor: null }) as ReturnType<typeof prediction>;

function Where() {
  const l = useLocation();
  return <p data-testid="where">{l.pathname}</p>;
}

function open(path: string, version: "old" | "new" = "new", p = high()) {
  localStorage.setItem("rp.coach.version", version);
  const data = rosterData();
  const card = makeRower(data, predictions({ [ann]: p, [ben]: null }), ann, ASOF, "monday");
  return render(
    <VersionProvider>
      <MemoryRouter initialEntries={[path]}>
        <Where />
        <Routes>
          <Route path="/rowers/*" element={<RowerPageV2 rower={card} data={data} startsOn="monday" asOf={ASOF} clubId="c-1" />} />
        </Routes>
      </MemoryRouter>
    </VersionProvider>,
  );
}

beforeEach(() => {
  athleteDetails.mockReset().mockResolvedValue({ [ann]: { birthDate: new Date(2004, 5, 1), weightKg: 74 } });
  rowerPosts.mockReset().mockResolvedValue([{ sessionId: "p1", photoUrl: null }]);
  rowerTests.mockReset().mockResolvedValue([]);
  clubTests.mockReset().mockResolvedValue([]);
  coachEnteredBests.mockReset().mockResolvedValue([]);
  termMarks.mockReset().mockResolvedValue({ marks: ["present", "late", "absent", "present"], span: "this term" });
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
    expect(await screen.findByText("75% · 3 of 4")).toBeInTheDocument();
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
    localStorage.setItem("rp.coach.version", "new");
    const data = rosterData();
    data.sessions = [];
    data.declaredBests = [{ id: "d1", user_id: ann, distance_m: 2000, time_ms: 425_000, set_on: "2026-10-01" }];
    const card = makeRower(data, predictions({ [ann]: high(), [ben]: null }), ann, ASOF, "monday");
    render(
      <VersionProvider>
        <MemoryRouter initialEntries={["/rowers/ann"]}>
          <Routes><Route path="/rowers/*" element={<RowerPageV2 rower={card} data={data} startsOn="monday" asOf={ASOF} clubId="c-1" />} /></Routes>
        </MemoryRouter>
      </VersionProvider>,
    );
    fireEvent.click(await screen.findByRole("button", { name: /From 1 piece, 1 Oct/ }));
    const list = screen.getByRole("list", { name: "Pieces behind the prediction" });
    expect(within(list).getByRole("link")).toHaveAttribute("href", "/rowers/ann/tests");
  });

  test("notesLinksToTheNotebookPage", async () => {
    open("/rowers/ann/notes");
    expect(await screen.findByRole("link", { name: /notebook/i })).toHaveAttribute("href", "/notepad/notebook/rower/ann");
  });

  test("theOldRowerPageHasNoExplanation", async () => {
    const data = rosterData();
    const card = makeRower(data, predictions({ [ann]: high(), [ben]: null }), ann, ASOF, "monday");
    render(<MemoryRouter><RowerPage rower={card} data={data} startsOn="monday" asOf={ASOF} clubId="c-1" /></MemoryRouter>);
    await screen.findByText("Posts");
    expect(screen.queryByText(/pieces?, /)).toBeNull();
    expect(screen.queryByRole("navigation", { name: "Rower sections" })).toBeNull();
  });
});
