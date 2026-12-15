import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Prediction } from "../../paceEngine/prediction";
import type { RosterData } from "../predictions/rosterData";
import type { CoachWorkout, WorkoutPiece } from "../rules/calendarTypes";
import type { NotepadScore } from "../rules/notepadRules";
import { targetSplitMs } from "../rules/workoutRules";
import { NotebookPage } from "./NotebookPage";
import { VersionProvider } from "../version/VersionContext";
import { NotebookRowerPage } from "./NotebookRowerPage";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({ tag: "client" }) }));
const wk = vi.hoisted(() => ({ clubWorkouts: vi.fn(), workoutAudiences: vi.fn(), linkedSessions: vi.fn() }));
vi.mock("../workouts/workoutService", () => wk);
const svc = vi.hoisted(() => ({ loadNotepads: vi.fn(), loadScoresFor: vi.fn() }));
vi.mock("./notepadService", () => svc);
const roster = vi.hoisted(() => ({ loadRosterData: vi.fn() }));
vi.mock("../predictions/rosterData", async (importActual) => ({ ...(await importActual<typeof import("../predictions/rosterData")>()), ...roster }));

const NOW = new Date(2026, 11, 16, 9, 0);
const profile = (id: string, name: string) => ({ id, display_name: name, avatar_path: null, category: "senior", gender: "F", is_private: false, is_coach: null, weekly_target_m: 0, created_at: "2026-01-01T09:00:00Z" });
const rosterData = (): RosterData => ({
  profiles: [profile("ann", "Ann Archer"), profile("ben", "Ben Brook"), profile("cat", "Cat Cole")],
  squads: [{ id: "sq-w", name: "Senior women", memberIds: ["ann", "cat"] }, { id: "sq-m", name: "Senior men", memberIds: ["ben"] }],
  totals: [], sessions: [], twoKs: [], privateDetails: {}, declaredBests: [],
});
const piece: WorkoutPiece = { kind: "distance", value: 2000, reps: 2, restMs: null, rateMin: null, rateMax: null, splitMs: null };
const workout = (id: string, day: string, o: Partial<CoachWorkout> = {}): CoachWorkout =>
  ({ id, clubId: "c1", title: `${id} 2 × 2,000m`, workoutDate: day, startTime: "17:30:00", zone: "UT1", pieces: [piece], audience: "club", ...o });
const seg = (position: number, splitMs: number) =>
  ({ sessionDate: "2026-12-10", position, label: "main", distanceM: 2000, timeMs: splitMs * 4, splitMs, rate: 22, repDistanceM: null });
const noted = (o: Partial<NotepadScore>): NotepadScore => ({
  workoutId: "old", userId: "ann", pieceIndex: 0, splitMs: 110_000, timeMs: null, distanceM: null, rate: null, satOut: false,
  source: "typed", splits500Ms: null, ...o,
});
const showable = (total: number) => ({ confidenceScore: "High", predictedTotalTimeSeconds: total, targetDistanceM: 2000 }) as Prediction;
const runner = async (_d: RosterData, asOfs: Date[]) => {
  const day = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const line = (p: Prediction | null) => new Map<string, Prediction | null>(asOfs.map((d) => [day(d), p]));
  return new Map([["ann", line(showable(440))], ["ben", line(showable(400))], ["cat", line(null)]]);
};

beforeEach(() => {
  for (const f of [...Object.values(wk), ...Object.values(svc), ...Object.values(roster)]) f.mockReset();
  wk.clubWorkouts.mockResolvedValue([
    workout("future", "2026-12-20"), workout("today", "2026-12-16"), workout("recent", "2026-12-10"),
    workout("old", "2026-12-03"), workout("empty", "2026-12-01"),
  ]);
  wk.workoutAudiences.mockResolvedValue(new Map(["future", "today", "recent", "old", "empty"].map((id) => [id, new Set(["ann", "ben", "cat"])])));
  wk.linkedSessions.mockResolvedValue([
    { userId: "ann", workoutId: "recent", segments: [seg(0, 112_000), seg(1, 114_000)] },
    { userId: "ben", workoutId: "recent", segments: [seg(0, 104_000), seg(1, 104_000)] },
  ]);
  svc.loadNotepads.mockResolvedValue([{ workoutId: "recent", clubId: "c1", blocks: [], notes: "Rates high.", rowerOrder: ["cat"] }]);
  svc.loadScoresFor.mockResolvedValue([noted({}), noted({ workoutId: "today", splitMs: 100_000 })]);
  roster.loadRosterData.mockResolvedValue(rosterData());
});

const openBook = () => render(<MemoryRouter><NotebookPage clubId="c1" now={NOW} runner={runner} /></MemoryRouter>);
const rows = () => within(screen.getByRole("table")).getAllByRole("row").slice(1).map((r) => [...r.children].map((c) => c.textContent));

describe("the notebook", () => {
  it("notebookBySquadSplitsAgainstTarget", async () => {
    openBook();
    // Opens on the newest past page: today's and upcoming workouts aren't pages, nor one with nothing on it.
    expect(await screen.findByRole("heading", { name: "recent 2 × 2,000m" })).toBeInTheDocument();
    expect(screen.getByText(/Page 2 of 2/)).toBeInTheDocument();
    expect(rows()).toEqual([
      ["Cat C.", "–", "–", "–"],
      ["Ann A.", "1:52.0", "1:54.0", "1:53.0"],
      ["Ben B.", "1:44.0", "1:44.0", "1:44.0"],
      ["Squad", "1:48.0", "1:49.0", "1:48.5"],
    ]);
    expect(screen.getByText("Rates high.")).toBeInTheDocument();
    expect(screen.getByText("2 posted")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Edit page" })).toHaveAttribute("href", "/notepad?workout=recent");

    // Against target: each split against the rower's target from today's prediction (UT1, 2,000m).
    fireEvent.click(screen.getByRole("button", { name: "Against target" }));
    const annTarget = targetSplitMs(piece, "UT1", 110)!;
    const benTarget = targetSplitMs(piece, "UT1", 100)!;
    const sign = (ms: number) => `${ms > 0 ? "+" : ms < 0 ? "−" : "±"}${(Math.abs(ms) / 1000).toFixed(1)}`;
    const table = await screen.findByRole("table");
    expect(within(table).getAllByRole("row")[2].children[1].textContent).toBe(sign(112_000 - annTarget));
    expect(within(table).getAllByRole("row")[3].children[3].textContent).toBe(sign(104_000 - benTarget));
    // Cat has no showable prediction: no target, a dash.
    expect(within(table).getAllByRole("row")[1].children[1].textContent).toBe("–");

    // A squad shows only its rowers, and only the pages its rowers were in.
    fireEvent.change(screen.getByRole("combobox", { name: "Squad" }), { target: { value: "sq-m" } });
    fireEvent.click(screen.getByRole("button", { name: "Splits" }));
    expect(rows().map((r) => r[0])).toEqual(["Ben B.", "Squad"]);
    expect(screen.getByText(/Page 2 of 2/)).toBeInTheDocument();
  });

  it("turns the page with the arrows", async () => {
    openBook();
    await screen.findByRole("heading", { name: "recent 2 × 2,000m" });
    expect(screen.getByRole("button", { name: "Newer page" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Older page" }));
    expect(screen.getByRole("heading", { name: "old 2 × 2,000m" })).toBeInTheDocument();
    expect(screen.getByText("1 you noted")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Older page" })).toBeDisabled();
    expect(screen.getByRole("link", { name: "Ann A." })).toHaveAttribute("href", "/notepad/notebook/rower/ann");
  });

  it("says when there are no pages yet", async () => {
    wk.clubWorkouts.mockResolvedValue([workout("empty", "2026-12-01")]);
    svc.loadNotepads.mockResolvedValue([]);
    svc.loadScoresFor.mockResolvedValue([]);
    wk.linkedSessions.mockResolvedValue([]);
    openBook();
    expect(await screen.findByText(/No pages yet/)).toBeInTheDocument();
  });

  it("a failed load says so and Try again loads again", async () => {
    wk.clubWorkouts.mockRejectedValueOnce(new Error("Network down."));
    openBook();
    expect(await screen.findByText("Couldn’t load the notebook. Network down.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "recent 2 × 2,000m" })).toBeInTheDocument();
  });
});

describe("a rower's line", () => {
  it("is newest first with today's still being written, and opens each page", async () => {
    render(<MemoryRouter><NotebookRowerPage rowerId="ann" clubId="c1" now={NOW} runner={runner} /></MemoryRouter>);
    expect(await screen.findByRole("heading", { level: 1, name: "Ann Archer" })).toBeInTheDocument();
    expect(screen.getByText("Senior women · last 2 pages")).toBeInTheDocument();
    const items = screen.getAllByRole("listitem");
    expect(items.map((li) => li.querySelector(".rs-name")?.textContent)).toEqual([
      "today 2 × 2,000m · today", "recent 2 × 2,000m", "old 2 × 2,000m",
    ]);
    expect(within(items[1]).getByRole("link")).toHaveAttribute("href", "/notepad?workout=recent");
    expect(items[1]).toHaveTextContent("1:52.0 · 1:54.0");
    expect(screen.getByText("2 of 2")).toBeInTheDocument();
    // Today's 1:40.0 isn't counted: the fastest is 1:50.0 from the old page.
    const stats = document.querySelector(".rs-stats")!;
    expect(within(stats as HTMLElement).getByText("1:50.0")).toBeInTheDocument();
    expect(screen.getByText(/Today’s session is still being written/)).toBeInTheDocument();
  });
});

describe("the notebook in the new version", () => {
  const openVersion = (version: "old" | "new") => {
    localStorage.setItem("rp.coach.version", version);
    render(<MemoryRouter><VersionProvider><NotebookPage clubId="c1" now={NOW} runner={runner} /></VersionProvider></MemoryRouter>);
  };
  afterEach(() => localStorage.clear());

  function quietPage() {
    wk.clubWorkouts.mockResolvedValue([workout("quiet", "2026-12-10")]);
    wk.workoutAudiences.mockResolvedValue(new Map([["quiet", new Set(["ann", "ben", "cat"])]]));
    wk.linkedSessions.mockResolvedValue([]);
    svc.loadNotepads.mockResolvedValue([{ workoutId: "quiet", clubId: "c1", blocks: [], notes: "Wind was up.", rowerOrder: [] }]);
    svc.loadScoresFor.mockResolvedValue([]);
  }

  it("pageHasOnePrimaryAction: none", async () => {
    quietPage();
    openVersion("new");
    await screen.findByText("No scores yet for this session");
    expect(document.querySelectorAll(".d-primary")).toHaveLength(0);
  });

  it("aPageWithNoScoresSaysSoAndOffersAddScores", async () => {
    quietPage();
    openVersion("new");
    expect(await screen.findByText("No scores yet for this session")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Add scores" })).toHaveAttribute("href", "/notepad?workout=quiet");
  });

  it("theOldVersionStillShowsTheTable", async () => {
    quietPage();
    openVersion("old");
    await screen.findByRole("table");
    expect(screen.queryByText("No scores yet for this session")).toBeNull();
  });

  it("aNotYetCellOnATestPageLinksToTheRower", async () => {
    wk.clubWorkouts.mockResolvedValue([workout("t1", "2026-12-10", { title: "2k test", testKey: "2k", pieces: [{ ...piece, reps: 1 }] })]);
    wk.workoutAudiences.mockResolvedValue(new Map([["t1", new Set(["ann", "ben", "cat"])]]));
    wk.linkedSessions.mockResolvedValue([]);
    svc.loadNotepads.mockResolvedValue([{ workoutId: "t1", clubId: "c1", blocks: [], notes: "Windy.", rowerOrder: [] }]);
    svc.loadScoresFor.mockResolvedValue([noted({ workoutId: "t1", userId: "ann", splitMs: 104_600, timeMs: 418_400 })]);
    openVersion("new");
    const cells = await screen.findAllByRole("link", { name: "not yet" });
    expect(cells.map((c) => c.getAttribute("href")).sort()).toEqual(["/rowers/ben", "/rowers/cat"]);
  });

  it("theOldVersionShowsNotYetAsPlainText", async () => {
    wk.clubWorkouts.mockResolvedValue([workout("t1", "2026-12-10", { title: "2k test", testKey: "2k", pieces: [{ ...piece, reps: 1 }] })]);
    wk.workoutAudiences.mockResolvedValue(new Map([["t1", new Set(["ann", "ben", "cat"])]]));
    wk.linkedSessions.mockResolvedValue([]);
    svc.loadNotepads.mockResolvedValue([{ workoutId: "t1", clubId: "c1", blocks: [], notes: "Windy.", rowerOrder: [] }]);
    svc.loadScoresFor.mockResolvedValue([noted({ workoutId: "t1", userId: "ann", splitMs: 104_600, timeMs: 418_400 })]);
    openVersion("old");
    expect(await screen.findAllByText("not yet")).toHaveLength(2);
    expect(screen.queryByRole("link", { name: "not yet" })).toBeNull();
  });
});
