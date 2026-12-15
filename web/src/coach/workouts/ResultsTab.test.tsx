import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, Link, RouterProvider } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CoachWorkout } from "../rules/calendarTypes";
import type { CoachNotepad, NotepadScore } from "../rules/notepadRules";
import { deltaText } from "../rules/notebookRules";
import { targetSplitMs } from "../rules/workoutRules";
import { members, piece, rosterData, runner, score, seg, test2k, workout } from "./resultsFixtures";
import { ResultsTab } from "./ResultsTab";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({ tag: "client" }) }));
const wk = vi.hoisted(() => ({ loadWorkout: vi.fn(), workoutAudiences: vi.fn(), linkedSessions: vi.fn() }));
vi.mock("./workoutService", async (importActual) => ({ ...(await importActual<object>()), ...wk }));
const cal = vi.hoisted(() => ({ loadMembers: vi.fn(), loadSquads: vi.fn(), coachesNotRowing: vi.fn() }));
vi.mock("../calendar/calendarService", async (importActual) => ({ ...(await importActual<object>()), ...cal }));
const svc = vi.hoisted(() => ({
  loadNotepad: vi.fn(), loadScores: vi.fn(), loadPostedSplits: vi.fn(), savePage: vi.fn(), saveScore: vi.fn(), deleteScore: vi.fn(),
}));
vi.mock("../notepad/notepadService", () => svc);
const roster = vi.hoisted(() => ({ loadRosterData: vi.fn() }));
vi.mock("../predictions/rosterData", async (importActual) => ({ ...(await importActual<object>()), ...roster }));
const tt = vi.hoisted(() => ({ loadStandings: vi.fn(), recordTestTimes: vi.fn() }));
vi.mock("./testTimesService", () => tt);
const pic = vi.hoisted(() => ({ svgToPng: vi.fn(), sharePicture: vi.fn(), canShareFiles: vi.fn(), canCopyPicture: vi.fn(), sharesByTouch: vi.fn() }));
vi.mock("../share/sharePicture", async (importActual) => ({ ...(await importActual<object>()), ...pic }));

const NOW = new Date(2026, 11, 16, 9, 0);
const mocks = [wk, cal, svc, roster, tt, pic];

function setUp(o: { w?: CoachWorkout; scores?: NotepadScore[]; page?: CoachNotepad | null; splits?: Map<string, number[]> } = {}) {
  wk.loadWorkout.mockResolvedValue(o.w ?? workout());
  svc.loadScores.mockResolvedValue(o.scores ?? []);
  svc.loadNotepad.mockResolvedValue(o.page ?? null);
  svc.loadPostedSplits.mockResolvedValue(o.splits ?? new Map());
}

async function open(run: typeof runner = runner) {
  const router = createMemoryRouter([
    { path: "/session", element: <><Link to="/away">Away</Link><ResultsTab workoutId="w1" clubId="c-1" clubName="Riverside BC" now={NOW} runner={run} /></> },
    { path: "*", element: <p>Elsewhere</p> },
  ], { initialEntries: ["/session"] });
  const view = render(<RouterProvider router={router} />);
  await screen.findByRole("table");
  return { router, ...view };
}

const box = (name: RegExp | string) => screen.getByRole("button", { name });
const names = () => [...document.querySelectorAll(".er-rower")].map((e) => e.textContent);
const line = (name: string) => screen.getByRole("link", { name }).closest("tr")!;
const bar = () => screen.getByRole("form", { name: "Score" });
const type = (field: string, value: string) => fireEvent.change(within(bar()).getByRole("textbox", { name: field }), { target: { value } });

beforeEach(() => {
  for (const f of mocks.flatMap((m) => Object.values(m))) f.mockReset();
  wk.workoutAudiences.mockResolvedValue(new Map([["w1", new Set(["ann", "ben", "cat", "dan"])]]));
  wk.linkedSessions.mockResolvedValue([
    { userId: "ann", workoutId: "w1", segments: [seg(0, 101_000), seg(1, 103_000), seg(2, 102_000), seg(3, 100_000)] },
    { userId: "ben", workoutId: "w1", segments: [seg(0, 104_000), seg(1, 105_000)] },
  ]);
  cal.loadMembers.mockResolvedValue(members());
  cal.loadSquads.mockResolvedValue([]);
  cal.coachesNotRowing.mockResolvedValue(new Set());
  for (const f of [svc.savePage, svc.saveScore, svc.deleteScore, tt.recordTestTimes, pic.sharePicture]) f.mockResolvedValue(undefined);
  roster.loadRosterData.mockImplementation(async () => rosterData());
  tt.loadStandings.mockResolvedValue(new Map());
  pic.svgToPng.mockResolvedValue(new Blob(["png"], { type: "image/png" }));
  pic.canShareFiles.mockReturnValue(false);
  pic.canCopyPicture.mockReturnValue(true);
  setUp();
});

describe("the results table", () => {
  it("leaves out a coach who doesn't row, unless they took part", async () => {
    cal.coachesNotRowing.mockResolvedValue(new Set(["ann", "cat", "dan"]));
    setUp({ scores: [score({ userId: "cat" })] });
    await open();
    expect(names()).toEqual(["Ann Archer", "Ben Brook", "Cat Cole"]);
  });

  it("a load that began before a score was saved doesn't take the score away", async () => {
    await open();
    let answer!: (s: NotepadScore[]) => void;
    svc.loadScores.mockReturnValueOnce(new Promise<NotepadScore[]>((r) => { answer = r; }));
    act(() => { document.dispatchEvent(new Event("visibilitychange")); });
    await waitFor(() => expect(svc.loadScores).toHaveBeenCalledTimes(2));
    fireEvent.click(box(/^Cat Cole, piece 1/));
    type("Split", "144.6");
    fireEvent.click(within(bar()).getByRole("button", { name: /^Next/ }));
    await waitFor(() => expect(svc.saveScore).toHaveBeenCalledTimes(1));
    await act(async () => { await Promise.resolve(); });
    await act(async () => { answer([]); await new Promise((r) => setTimeout(r, 0)); });
    expect(box("Cat Cole, piece 1: 1:44.6, typed by a coach")).toBeInTheDocument();
  });

  it("rowers down, reps across, then each average and the squad's", async () => {
    await open();
    expect(names()).toEqual(["Ann Archer", "Ben Brook", "Cat Cole", "Dan Dale"]);
    expect([...line("Ann Archer").querySelectorAll("td")].slice(1).map((c) => c.textContent)).toEqual(["1:41.0", "1:43.0", "1:42.0", "1:40.0", "1:41.5"]);
    const foot = [...document.querySelectorAll("tfoot td")].slice(1).map((c) => c.textContent);
    expect(foot.slice(0, 4)).toEqual(["1:42.5", "1:44.0", "1:42.0", "1:40.0"]);
    expect(line("Ben Brook")).toHaveTextContent("2 of 4");
    expect(line("Cat Cole")).toHaveTextContent("Absent");
  });

  it("marks a post and a typed number differently, and a post wins", async () => {
    setUp({ scores: [score({ userId: "ben", pieceIndex: 0, splitMs: 101_000 }), score({ userId: "cat", pieceIndex: 1, splitMs: 103_400 }), score({ userId: "dan", pieceIndex: 2, splitMs: null, satOut: true })] });
    await open();
    const posted = box("Ben Brook, piece 1: 1:44.0, from their own post");
    expect(posted.querySelector(".np-dot")).not.toHaveClass("er-ring");
    expect(box("Cat Cole, piece 2: 1:43.4, typed by a coach").querySelector(".np-dot")).toHaveClass("er-ring");
    expect(box("Dan Dale, piece 3: sat out")).toHaveTextContent("out");
    fireEvent.click(posted);
    expect(within(bar()).queryByRole("textbox")).toBeNull();
    expect(within(bar()).getByText(/A post is used over a typed number/)).toBeInTheDocument();
    fireEvent.click(within(bar()).getByRole("button", { name: "Clear the typed one" }));
    await waitFor(() => expect(svc.deleteScore).toHaveBeenCalledWith({ tag: "client" }, "w1", "ben", 0));
  });

  it("vs target: the coach's own split, faster as minus", async () => {
    await open();
    fireEvent.click(screen.getByRole("button", { name: "vs target" }));
    const cells = [...line("Ann Archer").querySelectorAll("td")].slice(1);
    expect(cells.map((c) => c.textContent)).toEqual([101_000, 103_000, 102_000, 100_000, 101_500].map((ms) => deltaText(ms - 102_000)));
    expect(cells[0].querySelector(".rs-ahead")).not.toBeNull();
    expect(cells[1].querySelector(".rs-behind")).not.toBeNull();
    expect(line("Ann Archer")).toHaveTextContent("Target 1:42.0");
  });

  it("Auto targets come from each rower's own prediction, and say so without one", async () => {
    const auto = piece({ splitMs: null });
    setUp({ w: workout({ pieces: [auto] }) });
    await open();
    await waitFor(() => expect(line("Cat Cole")).toHaveTextContent("No target yet"));
    fireEvent.click(screen.getByRole("button", { name: "vs target" }));
    const at = (name: string) => line(name).querySelectorAll("td")[1].textContent;
    expect(at("Ann Archer")).toBe(deltaText(101_000 - targetSplitMs(auto, "UT2", 105)!));
    expect(at("Ben Brook")).toBe(deltaText(104_000 - targetSplitMs(auto, "UT2", 110)!));
  });

  it("targets that can't be worked out say why, and the splits stay", async () => {
    setUp({ w: workout({ pieces: [piece({ splitMs: null })] }) });
    await open(() => Promise.reject(new Error("engine broke")));
    expect(await screen.findByRole("alert")).toHaveTextContent("engine broke");
    // Nobody is told there aren't enough posts when it was the sum that failed.
    expect(line("Cat Cole")).not.toHaveTextContent("No target yet");
    expect(box("Ann Archer, piece 1: 1:41.0, from their own post")).toBeInTheDocument();
  });

  it("All, Done and Not done; Not yet on the day itself", async () => {
    const { unmount } = await open();
    fireEvent.click(screen.getByRole("button", { name: "Done 1" }));
    expect(names()).toEqual(["Ann Archer"]);
    fireEvent.click(screen.getByRole("button", { name: "Not done 3" }));
    expect(names()).toEqual(["Ben Brook", "Cat Cole", "Dan Dale"]);
    unmount();
    setUp({ w: workout({ workoutDate: "2026-12-16" }) });
    await open();
    expect(screen.getByRole("button", { name: "Not yet 3" })).toBeInTheDocument();
    expect(line("Cat Cole")).toHaveTextContent("Not yet");
  });

  it("many pieces add the best and the fade", async () => {
    setUp({ w: workout({ pieces: [piece({ reps: 6 })] }) });
    wk.linkedSessions.mockResolvedValue([{ userId: "ben", workoutId: "w1", segments: [0, 1, 2, 3, 4, 5].map((i) => seg(i, i < 3 ? 100_000 : 102_000)) }]);
    await open();
    expect([...line("Ben Brook").querySelectorAll("td")].slice(-3).map((c) => c.textContent)).toEqual(["1:41.0", "1:40.0", "+2.0"]);
  });

  it("a failed read says so, and Try again reads again", async () => {
    wk.loadWorkout.mockRejectedValueOnce(new Error("Network down."));
    const router = createMemoryRouter([{ path: "/", element: <ResultsTab workoutId="w1" clubId="c-1" clubName={null} now={NOW} runner={runner} /> }]);
    render(<RouterProvider router={router} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t load the results. Network down.");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("table")).toBeInTheDocument();
  });

  it("nothing in yet offers Add scores", async () => {
    wk.linkedSessions.mockResolvedValue([]);
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Add scores" }));
    expect(box("Ann Archer, piece 1: empty")).toHaveAttribute("aria-pressed", "true");
  });

  it("erg order: the saved order first, then names; moving one saves the page with its note kept", async () => {
    setUp({ page: { workoutId: "w1", clubId: "c-1", blocks: [], notes: "Rates high.", rowerOrder: ["cat"] } });
    await open();
    expect(names()).toEqual(["Cat Cole", "Ann Archer", "Ben Brook", "Dan Dale"]);
    fireEvent.click(screen.getByRole("button", { name: "Erg order" }));
    const dialog = screen.getByRole("dialog", { name: "Erg order" });
    fireEvent.click(within(dialog).getByRole("button", { name: /Cat Cole/ }));
    fireEvent.click(within(dialog).getByRole("button", { name: /Ben Brook/ }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Done" }));
    expect(names()).toEqual(["Ann Archer", "Ben Brook", "Cat Cole", "Dan Dale"]);
    await waitFor(() => expect(svc.savePage).toHaveBeenCalled(), { timeout: 2000 });
    expect(svc.savePage.mock.calls[0].slice(3)).toEqual(["Rates high.", ["ann", "ben", "cat", "dan"]]);
  });

  it("the extra text and tables stay, and loading never saves", async () => {
    setUp({ page: { workoutId: "w1", clubId: "c-1", blocks: [{ id: "t", kind: "text", text: "Kept", title: "", cells: [] }], notes: "", rowerOrder: [] } });
    await open();
    expect(screen.getByRole("textbox", { name: "Text" })).toHaveValue("Kept");
    await act(() => new Promise((r) => setTimeout(r, 1000)));
    expect(svc.savePage).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Add table" }));
    await waitFor(() => expect(svc.savePage).toHaveBeenCalledTimes(1), { timeout: 2000 });
    expect(svc.savePage.mock.calls[0][2].map((b: { kind: string }) => b.kind)).toEqual(["text", "table"]);
  });
});

describe("the typing bar", () => {
  it("a split and a rate; Next saves and goes past the ones already posted", async () => {
    wk.linkedSessions.mockResolvedValue([{ userId: "ben", workoutId: "w1", segments: [seg(0, 104_000)] }]);
    await open();
    fireEvent.click(box("Ann Archer, piece 1: empty"));
    type("Split", "144.6");
    type("Rate", "27");
    fireEvent.click(within(bar()).getByRole("button", { name: /^Next · Cat/ }));
    await waitFor(() => expect(svc.saveScore).toHaveBeenCalledWith({ tag: "client" }, {
      workoutId: "w1", userId: "ann", pieceIndex: 0, splitMs: 104_600, timeMs: null, distanceM: null, rate: 27, satOut: false, source: "typed", splits500Ms: null,
    }));
    expect(box("Ann Archer, piece 1: 1:44.6, typed by a coach")).toBeInTheDocument();
    expect(within(bar()).getByText("Cat Cole · piece 1")).toBeInTheDocument();
  });

  it("Sat out moves on, Clear takes a score off", async () => {
    wk.linkedSessions.mockResolvedValue([]);
    setUp({ scores: [score({ userId: "cat", splitMs: 103_000 })] });
    await open();
    fireEvent.click(box("Ann Archer, piece 1: empty"));
    fireEvent.click(within(bar()).getByRole("button", { name: "Sat out" }));
    await waitFor(() => expect(svc.saveScore.mock.calls[0][1]).toMatchObject({ userId: "ann", satOut: true, splitMs: null }));
    fireEvent.click(box("Cat Cole, piece 1: 1:43.0, typed by a coach"));
    fireEvent.click(within(bar()).getByRole("button", { name: "Clear" }));
    await waitFor(() => expect(svc.deleteScore).toHaveBeenCalledWith({ tag: "client" }, "w1", "cat", 0));
    expect(box("Cat Cole, piece 1: empty")).toBeInTheDocument();
  });

  it("metres in a timed piece, with the split under", async () => {
    setUp({ w: workout({ title: "2 × 10:00", pieces: [piece({ kind: "time", value: 600_000, reps: 2 })] }) });
    wk.linkedSessions.mockResolvedValue([]);
    await open();
    fireEvent.click(box("Ann Archer, piece 1: empty"));
    fireEvent.click(within(bar()).getByRole("button", { name: "Metres" }));
    type("Metres", "2830");
    fireEvent.submit(bar());
    await waitFor(() => expect(svc.saveScore.mock.calls[0][1]).toMatchObject({ splitMs: 106_000, distanceM: 2830 }));
    expect(line("Ann Archer").querySelector(".np-box")).toHaveTextContent("2,8301:46.0");
  });

  it("a split no rower could hold isn't saved; a database error puts the box back", async () => {
    await open();
    fireEvent.click(box("Cat Cole, piece 1: empty"));
    type("Split", "15");
    fireEvent.submit(bar());
    expect(await within(bar()).findByText("Type a split between 0:30.0 and 10:00.0.")).toBeInTheDocument();
    expect(svc.saveScore).not.toHaveBeenCalled();
    svc.saveScore.mockRejectedValue(new Error("Only your club’s coaches can use the notepad."));
    type("Split", "144.6");
    fireEvent.submit(bar());
    expect(await screen.findByText("Only your club’s coaches can use the notepad.")).toBeInTheDocument();
    expect(box("Cat Cole, piece 1: empty")).toBeInTheDocument();
  });

  it("Escape closes it and the keys go back to the box", async () => {
    await open();
    fireEvent.click(box("Cat Cole, piece 1: empty"));
    fireEvent.keyDown(within(bar()).getByRole("textbox", { name: "Split" }), { key: "Escape" });
    expect(screen.queryByRole("form", { name: "Score" })).toBeNull();
    await waitFor(() => expect(box("Cat Cole, piece 1: empty")).toHaveFocus());
  });
});

describe("leaving the results", () => {
  it("a score still on its way is waited for", async () => {
    let settle: (v?: unknown) => void = () => {};
    svc.saveScore.mockReturnValue(new Promise((r) => { settle = r; }));
    const { router } = await open();
    fireEvent.click(box("Cat Cole, piece 1: empty"));
    type("Split", "144.6");
    fireEvent.submit(bar());
    await waitFor(() => expect(svc.saveScore).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole("link", { name: "Away" }));
    await new Promise((r) => setTimeout(r, 20));
    expect(router.state.location.pathname).toBe("/session");
    settle();
    expect(await screen.findByText("Elsewhere")).toBeInTheDocument();
  });

  it("a half-typed score asks first", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const { router } = await open();
    fireEvent.click(box("Cat Cole, piece 1: empty"));
    type("Split", "144");
    fireEvent.click(screen.getByRole("link", { name: "Away" }));
    await waitFor(() => expect(confirm).toHaveBeenCalledWith("Leave without saving?"));
    expect(router.state.location.pathname).toBe("/session");
    confirm.mockRestore();
  });

  it("a page that couldn't be saved asks Leave anyway?", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    svc.savePage.mockRejectedValue(new Error("offline"));
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Add text" }));
    fireEvent.click(screen.getByRole("link", { name: "Away" }));
    await waitFor(() => expect(confirm).toHaveBeenCalledWith("Couldn’t save: offline. Leave anyway?"));
    expect(await screen.findByText("Elsewhere")).toBeInTheDocument();
    confirm.mockRestore();
  });
});

describe("Counts as their 2k", () => {
  const typed = (userId: string, timeMs: number) => score({ userId, splitMs: Math.round(timeMs / 4), timeMs });
  const entered = (userId: string, timeMs: number, setOn: string, workoutId: string | null = null) =>
    ({ id: `${userId}-${setOn}`, userId, key: "2k", distanceM: 2000, timeMs, setOn, createdAt: `${setOn}T10:00:00Z`, workoutId });
  const toggle = (name: string) => screen.getByRole("checkbox", { name: `${name}: counts as their 2k` });
  const save = () => screen.getByRole("button", { name: "Save test times" });

  beforeEach(() => {
    wk.linkedSessions.mockResolvedValue([{ userId: "dan", workoutId: "w1", segments: [seg(0, 105_000, 2000)] }]);
    setUp({ w: test2k(), scores: [typed("ann", 388_000), typed("ben", 400_000), score({ userId: "cat", splitMs: 100_000 })] });
    tt.loadStandings.mockResolvedValue(new Map([
      ["ann", { entered: [entered("ann", 391_000, "2026-10-01")], photos: [] }], ["ben", { entered: [entered("ben", 395_000, "2026-10-01")], photos: [] }],
    ]));
  });

  it("is on for each typed time; a split alone needs a time, a post counts by itself", async () => {
    await open();
    await waitFor(() => expect(save()).toBeEnabled());
    expect(toggle("Ann Archer")).toBeChecked();
    expect(toggle("Ben Brook")).toBeChecked();
    expect(line("Cat Cole")).toHaveTextContent("Needs a time");
    expect(line("Dan Dale")).toHaveTextContent("Their post");
    expect(screen.getByText("2 test times ready. Nothing goes on the 2k board until you save.")).toBeInTheDocument();
  });

  it("lists who will change before saving anything, then saves them together", async () => {
    await open();
    await waitFor(() => expect(save()).toBeEnabled());
    fireEvent.click(save());
    const dialog = await screen.findByRole("dialog", { name: "Save 2 test times?" });
    expect(within(dialog).getAllByRole("listitem").map((l) => l.textContent)).toEqual([
      "Ann Archer 6:28.0was 6:31.0: new PB", "Ben Brook 6:40.0was 6:35.0: current level, PB stays 6:35.0",
    ]);
    expect(tt.recordTestTimes).not.toHaveBeenCalled();
    tt.loadStandings.mockResolvedValue(new Map([
      ["ann", { entered: [entered("ann", 388_000, "2026-12-14", "w1")], photos: [] }], ["ben", { entered: [entered("ben", 400_000, "2026-12-14", "w1")], photos: [] }],
    ]));
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(tt.recordTestTimes).toHaveBeenCalledTimes(1));
    expect(tt.recordTestTimes.mock.calls[0][1]).toBe("w1");
    expect(tt.recordTestTimes.mock.calls[0][2].map((r: { userId: string; result: object }) => [r.userId, r.result])).toEqual([
      ["ann", { distanceM: 2000, timeMs: 388_000 }], ["ben", { distanceM: 2000, timeMs: 400_000 }],
    ]);
    await waitFor(() => expect(line("Ann Archer")).toHaveTextContent("Saved"));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("one switched off isn't saved; everybody's switches them all", async () => {
    await open();
    await waitFor(() => expect(save()).toBeEnabled());
    fireEvent.click(toggle("Ben Brook"));
    fireEvent.click(save());
    expect(within(await screen.findByRole("dialog", { name: "Save 1 test time?" })).getAllByRole("listitem")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    const all = screen.getByRole("checkbox", { name: "Everyone’s counts as their 2k" });
    fireEvent.click(all);
    expect(toggle("Ben Brook")).toBeChecked();
    fireEvent.click(all);
    expect(toggle("Ann Archer")).not.toBeChecked();
    expect(save()).toBeDisabled();
  });

  it("a save the database refuses says none were saved and keeps the list", async () => {
    tt.recordTestTimes.mockRejectedValue(new Error("offline"));
    await open();
    await waitFor(() => expect(save()).toBeEnabled());
    fireEvent.click(save());
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Save" }));
    expect(await within(screen.getByRole("dialog")).findByRole("alert")).toHaveTextContent("Couldn’t save the test times. None were saved. offline");
  });

  it("times that couldn't be read say so, with nothing to save until they are", async () => {
    tt.loadStandings.mockRejectedValueOnce(new Error("offline"));
    await open();
    expect(await screen.findByRole("alert")).toHaveTextContent("offline");
    expect(screen.queryByRole("button", { name: "Save test times" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(save()).toBeEnabled());
  });

  it("isn't there for a club's own test, an ordinary session or before the day", async () => {
    for (const w of [test2k({ testKey: "club:t-1", pieces: [piece({ value: 3000, reps: 1 })] }), workout(), test2k({ workoutDate: "2026-12-20" })]) {
      setUp({ w });
      const { unmount } = await open();
      expect(screen.queryByText(/Counts as their/)).toBeNull();
      unmount();
    }
  });

  it("the typing bar opens on Time, and the splits open under a rower", async () => {
    setUp({ w: test2k(), scores: [score({ userId: "cat", splitMs: 104_600, timeMs: 418_400, rate: 31, source: "scanned", splits500Ms: [103_000, 105_000, 105_400, 105_000] })] });
    await open();
    fireEvent.click(box(/^Cat Cole’s splits/));
    expect(screen.getByText("1,500 m")).toBeInTheDocument();
    fireEvent.click(box("Ann Archer: empty"));
    expect(within(bar()).getByRole("button", { name: "Time" })).toHaveAttribute("aria-pressed", "true");
  });
});

describe("Share results", () => {
  const share = async () => {
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Share results" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Download picture" })).toBeEnabled());
    return screen.getByRole("dialog").querySelector("svg")!.textContent!;
  };

  it("has the squad's averages and no names, from three rowers on", async () => {
    wk.linkedSessions.mockResolvedValue(["ann", "ben", "cat"].map((userId, i) => ({ userId, workoutId: "w1", segments: [seg(0, 101_000 + i * 1000)] })));
    const text = await share();
    expect(text).toContain("4 × 500m");
    expect(text).toContain("1:42.0");
    for (const name of ["Ann", "Ben", "Cat", "Dan"]) expect(text).not.toContain(name);
  });

  it("with two in, it's the session and no average", async () => {
    const text = await share();
    expect(text).toContain("rowingpals.com/go");
    expect(text).not.toContain("1:42.5");
  });
});
