import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CoachWorkout, WorkoutPiece } from "../rules/calendarTypes";
import type { CoachNotepad, NotepadScore } from "../rules/notepadRules";
import { NotepadPage } from "./NotepadPage";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({ tag: "client" }) }));
const guard = vi.hoisted(() => vi.fn());
vi.mock("./useNotepadLeave", () => ({ useNotepadLeave: (np: { dirty: boolean }) => guard(np.dirty) }));
const wk = vi.hoisted(() => ({ loadWorkout: vi.fn(), workoutAudiences: vi.fn(), linkedSessions: vi.fn() }));
vi.mock("../workouts/workoutService", () => wk);
const cal = vi.hoisted(() => ({ loadMembers: vi.fn(), loadSquads: vi.fn() }));
vi.mock("../calendar/calendarService", async (importActual) => ({ ...(await importActual<typeof import("../calendar/calendarService")>()), ...cal }));
const svc = vi.hoisted(() => ({
  loadNotepad: vi.fn(), loadScores: vi.fn(), loadPostedSplits: vi.fn(), savePage: vi.fn(), saveScore: vi.fn(), deleteScore: vi.fn(),
}));
vi.mock("./notepadService", () => svc);

const piece = (o: Partial<WorkoutPiece> = {}): WorkoutPiece =>
  ({ kind: "distance", value: 500, reps: 3, restMs: 120_000, rateMin: 26, rateMax: 28, splitMs: null, ...o });
const workout = (o: Partial<CoachWorkout> = {}): CoachWorkout =>
  ({ id: "w1", clubId: "c1", title: "3 × 500m", workoutDate: "2026-12-14", startTime: "06:30:00", zone: "AT", pieces: [piece()], audience: "club", ...o });
const member = (id: string, displayName: string) => ({ id, displayName, side: null, gender: null, category: null });
const seg = (position: number, splitMs: number, distanceM = 500) =>
  ({ sessionDate: "2026-12-14", position, label: "main", distanceM, timeMs: splitMs * (distanceM / 500), splitMs, rate: 27, repDistanceM: null });
const score = (o: Partial<NotepadScore>): NotepadScore => ({
  workoutId: "w1", userId: "ann", pieceIndex: 0, splitMs: 100_000, timeMs: null, distanceM: null, rate: null, satOut: false,
  source: "typed", splits500Ms: null, ...o,
});

function setUp(o: { w?: CoachWorkout; scores?: NotepadScore[]; page?: CoachNotepad | null; splits?: Map<string, number[]> } = {}) {
  wk.loadWorkout.mockResolvedValue(o.w ?? workout());
  svc.loadScores.mockResolvedValue(o.scores ?? []);
  svc.loadNotepad.mockResolvedValue(o.page ?? null);
  svc.loadPostedSplits.mockResolvedValue(o.splits ?? new Map());
}

function open() {
  render(<MemoryRouter><NotepadPage workoutId="w1" clubId="c1" /></MemoryRouter>);
}

const box = (name: RegExp | string) => screen.getByRole("button", { name });

beforeEach(() => {
  for (const f of [...Object.values(wk), ...Object.values(cal), ...Object.values(svc)]) f.mockReset();
  guard.mockReset();
  wk.workoutAudiences.mockResolvedValue(new Map([["w1", new Set(["ann", "ben", "cat"])]]));
  wk.linkedSessions.mockResolvedValue([{ userId: "ben", workoutId: "w1", segments: [seg(0, 104_000), seg(1, 105_000)] }]);
  cal.loadMembers.mockResolvedValue([member("ann", "Ann Archer"), member("ben", "Ben Brook"), member("cat", "Cat Cole"), member("zed", "Zed Other")]);
  cal.loadSquads.mockResolvedValue([]);
  svc.savePage.mockResolvedValue(undefined);
  svc.saveScore.mockResolvedValue(undefined);
  svc.deleteScore.mockResolvedValue(undefined);
  setUp();
});

describe("the notepad", () => {
  it("lists the erg session’s rowers by name with a box per rep", async () => {
    open();
    await screen.findByText("Scores");
    const rows = within(screen.getByRole("table")).getAllByRole("row").slice(1);
    expect(rows.map((r) => within(r).getByRole("rowheader").textContent)).toEqual(["Ann A.", "Ben B.", "Cat C."]);
    expect(rows[0].querySelectorAll(".np-box")).toHaveLength(3);
    expect(screen.getByText(/Mon 14 Dec · 06:30 · Whole club · rest 2:00 · rate 26–28/)).toBeInTheDocument();
  });

  it("rowerPostShowsDot", async () => {
    open();
    const posted = await screen.findByRole("button", { name: "Ben Brook, piece 1: 1:44.0, from their own post" });
    expect(posted.querySelector(".np-dot")).not.toBeNull();
    expect(box("Ann Archer, piece 1: empty").querySelector(".np-dot")).toBeNull();
    expect(box("Ben Brook, piece 3: empty")).toHaveTextContent("–");
  });

  it("noScanButton", async () => {
    open();
    await screen.findByText("Scores");
    expect(screen.queryByRole("button", { name: /scan/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /camera/i })).toBeNull();
  });

  it("scannedOnIphoneShows", async () => {
    setUp({ scores: [score({ userId: "cat", pieceIndex: 1, splitMs: 103_400, source: "scanned" })] });
    open();
    const scanned = await screen.findByRole("button", { name: "Cat Cole, piece 2: 1:43.4" });
    expect(scanned.querySelector(".np-dot")).toBeNull();
  });

  it("the coach’s score wins over the post, and sat out shows out", async () => {
    setUp({ scores: [score({ userId: "ben", pieceIndex: 0, splitMs: 101_000 }), score({ userId: "ann", pieceIndex: 2, splitMs: null, satOut: true })] });
    open();
    expect(await screen.findByRole("button", { name: "Ben Brook, piece 1: 1:41.0" })).toBeInTheDocument();
    expect(box("Ann Archer, piece 3: sat out")).toHaveTextContent("out");
  });

  it("typedScoreKinds: a split, a rate, then Next saves and walks down the ergs", async () => {
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Ann Archer, piece 1: empty" }));
    const bar = screen.getByRole("form", { name: "Score" });
    expect(within(bar).getByText("Ann Archer · piece 1")).toBeInTheDocument();
    expect(within(bar).getByText("Type it off the monitor.")).toBeInTheDocument();
    expect(within(bar).getByRole("button", { name: "Split" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.change(within(bar).getByRole("textbox", { name: "Split" }), { target: { value: "144.6" } });
    fireEvent.change(within(bar).getByRole("textbox", { name: "Rate" }), { target: { value: "27" } });
    expect(within(bar).getByText("Split /500m")).toBeInTheDocument();
    fireEvent.click(within(bar).getByRole("button", { name: "Next · Ben B." }));
    await waitFor(() => expect(svc.saveScore).toHaveBeenCalledWith({ tag: "client" }, {
      workoutId: "w1", userId: "ann", pieceIndex: 0, splitMs: 104_600, timeMs: null, distanceM: null, rate: 27, satOut: false,
      source: "typed", splits500Ms: null,
    }));
    expect(box("Ann Archer, piece 1: 1:44.6")).toBeInTheDocument();
    expect(screen.getByText("Ben Brook · piece 1")).toBeInTheDocument();
    expect(screen.getByText("From their own post: 1:44.0. Yours changes only this page.")).toBeInTheDocument();
  });

  it("typedScoreKinds: the time of a distance piece becomes its split", async () => {
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Ann Archer, piece 1: empty" }));
    const bar = screen.getByRole("form", { name: "Score" });
    fireEvent.click(within(bar).getByRole("button", { name: "Time" }));
    fireEvent.change(within(bar).getByRole("textbox", { name: "Time" }), { target: { value: "144.6" } });
    expect(within(bar).getByText("= 1:44.6 /500m")).toBeInTheDocument();
    fireEvent.submit(bar);
    await waitFor(() => expect(svc.saveScore.mock.calls[0][1]).toMatchObject({ splitMs: 104_600, timeMs: 104_600 }));
  });

  it("typedScoreKinds: metres in a timed piece, shown as metres over the split", async () => {
    setUp({ w: workout({ title: "2 × 10:00", pieces: [piece({ kind: "time", value: 600_000, reps: 2 })] }) });
    open();
    expect(await screen.findByText("metres · split /500m")).toBeInTheDocument();
    fireEvent.click(box("Ann Archer, piece 1: empty"));
    const bar = screen.getByRole("form", { name: "Score" });
    expect(within(bar).getAllByRole("button").map((b) => b.textContent)).toContain("Metres");
    fireEvent.click(within(bar).getByRole("button", { name: "Metres" }));
    fireEvent.change(within(bar).getByRole("textbox", { name: "Metres" }), { target: { value: "2830" } });
    expect(within(bar).getByText("= 1:46.0 /500m")).toBeInTheDocument();
    fireEvent.submit(bar);
    await waitFor(() => expect(svc.saveScore.mock.calls[0][1]).toMatchObject({ splitMs: 106_000, distanceM: 2830 }));
    expect(box("Ann Archer, piece 1: 1:46.0")).toHaveTextContent("2,8301:46.0");
  });

  it("typedScoreKinds: Sat out saves and moves on; Clear takes a score off", async () => {
    setUp({ scores: [score({ userId: "cat", pieceIndex: 0, splitMs: 103_000 })] });
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Ann Archer, piece 1: empty" }));
    fireEvent.click(screen.getByRole("button", { name: "Sat out" }));
    await waitFor(() => expect(svc.saveScore.mock.calls[0][1]).toMatchObject({ userId: "ann", pieceIndex: 0, satOut: true, splitMs: null }));
    expect(box("Ann Archer, piece 1: sat out")).toBeInTheDocument();
    expect(screen.getByText("Ben Brook · piece 1")).toBeInTheDocument();
    fireEvent.click(box("Cat Cole, piece 1: 1:43.0"));
    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    await waitFor(() => expect(svc.deleteScore).toHaveBeenCalledWith({ tag: "client" }, "w1", "cat", 0));
    expect(box("Cat Cole, piece 1: empty")).toBeInTheDocument();
  });

  it("Escape closes the entry bar and the keys go back to the box; Done does the same", async () => {
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Ben Brook, piece 1: 1:44.0, from their own post" }));
    fireEvent.keyDown(screen.getByRole("textbox", { name: "Split" }), { key: "Escape" });
    expect(screen.queryByRole("form", { name: "Score" })).toBeNull();
    await waitFor(() => expect(box("Ben Brook, piece 1: 1:44.0, from their own post")).toHaveFocus());
    fireEvent.click(box("Cat Cole, piece 3: empty"));
    fireEvent.change(screen.getByRole("textbox", { name: "Split" }), { target: { value: "150" } });
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    await waitFor(() => expect(box("Cat Cole, piece 3: 1:50.0")).toHaveFocus());
    expect(screen.queryByRole("form", { name: "Score" })).toBeNull();
  });

  it("a split no rower could hold isn’t saved", async () => {
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Ann Archer, piece 1: empty" }));
    const bar = screen.getByRole("form", { name: "Score" });
    fireEvent.change(within(bar).getByRole("textbox", { name: "Split" }), { target: { value: "15" } });
    expect(within(bar).getByText("That isn’t a split a rower could hold.")).toBeInTheDocument();
    fireEvent.submit(bar);
    expect(await within(bar).findByText("Type a split between 0:30.0 and 10:00.0.")).toBeInTheDocument();
    expect(svc.saveScore).not.toHaveBeenCalled();
  });

  it("a database error shows as it comes and the box goes back", async () => {
    svc.saveScore.mockRejectedValue(new Error("Only your club’s coaches can use the notepad."));
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Ann Archer, piece 1: empty" }));
    const bar = screen.getByRole("form", { name: "Score" });
    fireEvent.change(within(bar).getByRole("textbox", { name: "Split" }), { target: { value: "144.6" } });
    fireEvent.submit(bar);
    expect(await screen.findByText("Only your club’s coaches can use the notepad.")).toBeInTheDocument();
    expect(box("Ann Archer, piece 1: empty")).toBeInTheDocument();
  });

  it("guards a typed score that isn’t saved", async () => {
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Ann Archer, piece 1: empty" }));
    expect(guard).toHaveBeenLastCalledWith(false);
    fireEvent.change(screen.getByRole("textbox", { name: "Split" }), { target: { value: "144" } });
    expect(guard).toHaveBeenLastCalledWith(true);
  });

  it("summaryOrEveryPiece", async () => {
    setUp({ w: workout({ title: "6 × 500m", pieces: [piece({ reps: 6 })] }) });
    wk.linkedSessions.mockResolvedValue([{ userId: "ben", workoutId: "w1", segments: [0, 1, 2, 3, 4, 5].map((i) => seg(i, i < 3 ? 100_000 : 102_000)) }]);
    open();
    const summary = await screen.findByRole("button", { name: "Summary" });
    expect(summary).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByRole("table")).toBeNull();
    const ben = screen.getByRole("button", { name: /Ben B\./ }).closest(".np-sum-row")!;
    expect(within(ben as HTMLElement).getByLabelText("Done")).toHaveTextContent("6/6");
    expect(within(ben as HTMLElement).getByLabelText("Average")).toHaveTextContent("1:41.0");
    expect(within(ben as HTMLElement).getByLabelText("Best")).toHaveTextContent("1:40.0");
    expect(within(ben as HTMLElement).getByLabelText("Fade")).toHaveTextContent("+2.0");
    expect(within(ben as HTMLElement).getByLabelText("Fade")).toHaveClass("np-warn");
    expect(screen.getByText(/Fade is the last 3 pieces against the first 3/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Ann A\./ }));
    expect(screen.getAllByRole("button", { name: /^Ann Archer, piece \d: empty$/ })).toHaveLength(6);
    fireEvent.click(screen.getByRole("button", { name: "Every piece" }));
    expect(within(screen.getByRole("table")).getAllByRole("columnheader")).toHaveLength(8);
    expect(screen.getByText("Scroll sideways for pieces 1–6. Names stay put.")).toBeInTheDocument();
  });

  it("a test shows time, split and rate, and the 500m splits scanned on the iPhone", async () => {
    setUp({
      w: workout({ title: "2k test", testKey: "2k", pieces: [] }),
      scores: [score({ userId: "cat", splitMs: 104_600, timeMs: 418_400, rate: 31, source: "scanned", splits500Ms: [103_000, 105_000, 105_400, 105_000] })],
    });
    wk.linkedSessions.mockResolvedValue([{ userId: "ben", workoutId: "w1", segments: [seg(0, 105_000, 2000)] }]);
    open();
    expect(await screen.findByText(/3 rowers/)).toBeInTheDocument();
    expect(screen.getByText("Test")).toBeInTheDocument();
    expect(box("Cat Cole: 6:58.4")).toBeInTheDocument();
    expect(box("Ben Brook: 7:00.0").querySelector(".np-dot")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Cat Cole" }));
    expect(screen.getByText("1,500 m")).toBeInTheDocument();
    expect(screen.getByText("500m splits read from the monitor on the iPhone. The photo wasn’t kept.")).toBeInTheDocument();
    fireEvent.click(box("Ann Archer: no result"));
    expect(screen.getByRole("button", { name: "Time" })).toHaveAttribute("aria-pressed", "true");
  });

  it("text boxes, tables and Notes save as the page a moment after typing", async () => {
    open();
    await screen.findByText("Scores");
    fireEvent.click(screen.getByRole("button", { name: "Add text" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Text" }), { target: { value: "Ratio!" } });
    fireEvent.click(screen.getByRole("button", { name: "Add table" }));
    fireEvent.click(screen.getByRole("button", { name: "+ Column" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Row 1, Rower" }), { target: { value: "Ann" } });
    fireEvent.change(screen.getByRole("textbox", { name: "Notes" }), { target: { value: "Rates high." } });
    expect(guard).toHaveBeenLastCalledWith(true);
    await waitFor(() => expect(svc.savePage).toHaveBeenCalledTimes(1), { timeout: 2000 });
    const [, id, blocks, notes, order] = svc.savePage.mock.calls[0];
    expect(id).toBe("w1");
    expect(blocks.map((b: { kind: string }) => b.kind)).toEqual(["text", "table"]);
    expect(blocks[0].text).toBe("Ratio!");
    expect(blocks[1].cells[0]).toEqual(["Rower", "Technique", "Next time", "Column 4"]);
    expect(blocks[1].cells[1][0]).toBe("Ann");
    expect(notes).toBe("Rates high.");
    expect(order).toEqual(["ann", "ben", "cat"]);
    await waitFor(() => expect(guard).toHaveBeenLastCalledWith(false));
    fireEvent.click(screen.getByRole("button", { name: "Remove table" }));
    expect(screen.queryByRole("button", { name: "+ Row" })).toBeNull();
  });

  it("notes another coach saved meanwhile are kept", async () => {
    const page = (notes: string) => ({ workoutId: "w1", clubId: "c1", blocks: [], notes, rowerOrder: [] });
    setUp({ page: page("Old") });
    open();
    await screen.findByText("Scores");
    svc.loadNotepad.mockResolvedValue(page("Theirs"));
    fireEvent.click(screen.getByRole("button", { name: "Add text" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Text" }), { target: { value: "Ratio!" } });
    await waitFor(() => expect(svc.savePage).toHaveBeenCalledTimes(1), { timeout: 2000 });
    expect(svc.savePage.mock.calls[0][3]).toBe("Theirs");
    await waitFor(() => expect(screen.getByRole("textbox", { name: "Notes" })).toHaveValue("Theirs"));
    svc.loadNotepad.mockResolvedValue(page("Theirs again"));
    fireEvent.change(screen.getByRole("textbox", { name: "Notes" }), { target: { value: "Mine" } });
    await waitFor(() => expect(svc.savePage).toHaveBeenCalledTimes(2), { timeout: 2000 });
    expect(svc.savePage.mock.calls[1][3]).toBe("Theirs again\n\nMine");
  });

  it("erg order: the saved order first, then names; tap a rower then their place", async () => {
    setUp({ page: { workoutId: "w1", clubId: "c1", blocks: [{ id: "t", kind: "text", text: "Kept", title: "", cells: [] }], notes: "Old", rowerOrder: ["cat"] } });
    open();
    await screen.findByText("Scores");
    expect(screen.getByRole("textbox", { name: "Text" })).toHaveValue("Kept");
    expect(screen.getByRole("textbox", { name: "Notes" })).toHaveValue("Old");
    const names = () => within(screen.getByRole("table")).getAllByRole("rowheader").map((h) => h.textContent);
    expect(names()).toEqual(["Cat C.", "Ann A.", "Ben B."]);
    fireEvent.click(screen.getByRole("button", { name: "Erg order" }));
    const dialog = screen.getByRole("dialog", { name: "Erg order" });
    fireEvent.click(within(dialog).getByRole("button", { name: /Cat Cole/ }));
    fireEvent.click(within(dialog).getByRole("button", { name: /Ben Brook/ }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Done" }));
    expect(names()).toEqual(["Ann A.", "Ben B.", "Cat C."]);
    await waitFor(() => expect(svc.savePage).toHaveBeenCalled(), { timeout: 2000 });
    expect(svc.savePage.mock.calls[0][4]).toEqual(["ann", "ben", "cat"]);
    await waitFor(() => expect(guard).toHaveBeenLastCalledWith(false));
  });

  it("the page going away some other way sends what’s waiting once, and an error is dropped", async () => {
    svc.savePage.mockRejectedValue(new Error("offline"));
    const { unmount } = render(<MemoryRouter><NotepadPage workoutId="w1" clubId="c1" /></MemoryRouter>);
    await screen.findByText("Scores");
    fireEvent.change(screen.getByRole("textbox", { name: "Notes" }), { target: { value: "Last words." } });
    unmount();
    expect(svc.savePage).toHaveBeenCalledTimes(1);
    expect(svc.savePage.mock.calls[0][3]).toBe("Last words.");
    await act(() => new Promise((r) => setTimeout(r, 1000)));
    expect(svc.savePage).toHaveBeenCalledTimes(1);
  });

  it("loading never saves the page", async () => {
    setUp({ page: { workoutId: "w1", clubId: "c1", blocks: [], notes: "Old", rowerOrder: [] } });
    open();
    await screen.findByText("Scores");
    await act(() => new Promise((r) => setTimeout(r, 1000)));
    expect(svc.savePage).not.toHaveBeenCalled();
    expect(guard).toHaveBeenLastCalledWith(false);
  });

  it("a failed load says so and Try again loads again", async () => {
    wk.loadWorkout.mockRejectedValueOnce(new Error("Network down."));
    open();
    expect(await screen.findByText("Couldn’t load the notepad. Network down.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Scores")).toBeInTheDocument();
  });

  it("an answer for an earlier erg session is dropped", async () => {
    let resolveOld: (w: CoachWorkout) => void = () => {};
    wk.loadWorkout.mockImplementationOnce(() => new Promise((r) => { resolveOld = r; }));
    wk.loadWorkout.mockResolvedValue(workout({ id: "w2", title: "Newer" }));
    wk.workoutAudiences.mockResolvedValue(new Map([["w1", new Set(["ann"])], ["w2", new Set(["ann"])]]));
    const { rerender } = render(<MemoryRouter><NotepadPage workoutId="w1" clubId="c1" /></MemoryRouter>);
    rerender(<MemoryRouter><NotepadPage workoutId="w2" clubId="c1" /></MemoryRouter>);
    expect(await screen.findByText("Newer")).toBeInTheDocument();
    await act(async () => resolveOld(workout({ title: "Older" })));
    expect(screen.queryByText("Older")).toBeNull();
  });
});

describe("the notepad", () => {
  const openVersion = () => {
    render(<MemoryRouter><NotepadPage workoutId="w1" clubId="c1" /></MemoryRouter>);
  };
  afterEach(() => localStorage.clear());

  it("pageHasOnePrimaryAction: none", async () => {
    openVersion();
    await screen.findByRole("button", { name: "Erg order" });
    expect(document.querySelectorAll(".d-primary")).toHaveLength(0);
  });

  it("anEmptySessionSaysSoAndOffersAddScores", async () => {
    wk.linkedSessions.mockResolvedValue([]);
    openVersion();
    expect(await screen.findByText("No scores yet for this session.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Add scores" }));
    expect(box("Ann Archer, piece 1: empty")).toHaveAttribute("aria-pressed", "true");
    // The boxes stay, so the coach can type straight away.
    expect(box("Ann Archer, piece 1: empty")).toBeInTheDocument();
  });

  it("aSessionWithAScoreDoesNotSayNoScores", async () => {
    openVersion();
    await screen.findByRole("button", { name: "Ben Brook, piece 1: 1:44.0, from their own post" });
    expect(screen.queryByText("No scores yet for this session.")).toBeNull();
  });

  it("aTestPageAndAManyPiecePageSayNoScoresToo", async () => {
    wk.linkedSessions.mockResolvedValue([]);
    setUp({ w: workout({ title: "2k test", testKey: "2k", pieces: [] }) });
    openVersion();
    expect(await screen.findByText("No scores yet for this session.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Add scores" }));
    expect(screen.getByRole("button", { name: "Time" })).toHaveAttribute("aria-pressed", "true");
  });

  it("aManyPiecePageOnTheSummaryViewSaysNoScores", async () => {
    wk.linkedSessions.mockResolvedValue([]);
    setUp({ w: workout({ pieces: [piece({ reps: 8 })] }) });
    openVersion();
    expect(await screen.findByText("No scores yet for this session.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Summary" })).toHaveAttribute("aria-pressed", "true");
  });
});
