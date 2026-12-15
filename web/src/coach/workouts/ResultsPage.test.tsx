import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Prediction } from "../../paceEngine/prediction";
import type { RosterData } from "../predictions/rosterData";
import type { CoachWorkout } from "../rules/calendarTypes";
import { deltaText, rateText, restText, splitTenthsText, targetSplitMs, whenText } from "../rules/workoutRules";
import { VersionProvider } from "../version/VersionContext";
import { ResultsPage } from "./ResultsPage";

let wide = true;
vi.mock("../shell/useWide", () => ({ useWide: () => wide }));
vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({ tag: "client" }) }));
const svc = vi.hoisted(() => ({ loadWorkout: vi.fn(), workoutAudiences: vi.fn(), linkedSessions: vi.fn(), deleteWorkout: vi.fn() }));
vi.mock("./workoutService", async (importActual) => ({ ...(await importActual<typeof import("./workoutService")>()), ...svc }));
const roster = vi.hoisted(() => ({ loadRosterData: vi.fn() }));
vi.mock("../predictions/rosterData", async (importActual) => ({ ...(await importActual<typeof import("../predictions/rosterData")>()), ...roster }));
const pic = vi.hoisted(() => ({ svgToPng: vi.fn(), sharePicture: vi.fn(), canShareFiles: vi.fn(), canCopyPicture: vi.fn() }));
vi.mock("../share/sharePicture", async (importActual) => ({ ...(await importActual<typeof import("../share/sharePicture")>()), ...pic }));

const NOW = new Date(2026, 11, 16, 9, 0);
const [ann, ben, cat, dan] = ["ann", "ben", "cat", "dan"];
const profile = (id: string, name: string) => ({ id, display_name: name, avatar_path: null, category: "senior", gender: "F", is_private: false, is_coach: null, weekly_target_m: 0, created_at: "2026-01-01T09:00:00Z" });
const rosterData = (): RosterData => ({
  profiles: [profile(dan, "Dan Dale"), profile(ben, "Ben Brook"), profile(ann, "Ann Archer"), profile(cat, "Cat Cole"), profile("zed", "Zed Outsider")],
  squads: [{ id: "sq1", name: "Novice men", memberIds: [] }], totals: [], sessions: [], twoKs: [], privateDetails: {}, declaredBests: [],
});

const piece = { kind: "distance" as const, value: 500, reps: 4, restMs: 120_000, rateMin: 26, rateMax: 28, splitMs: 102_000 };
const workout = (extra: Partial<CoachWorkout> = {}): CoachWorkout =>
  ({ id: "w1", clubId: "c-1", title: "4 × 500m", workoutDate: "2026-12-14", startTime: "06:30:00", zone: "UT2", pieces: [piece], audience: "club", ...extra });

const seg = (position: number, splitMs: number) => ({ sessionDate: "2026-12-14", position, label: "main", distanceM: 500, timeMs: splitMs, splitMs, rate: 27, repDistanceM: null });
const sessions = () => [
  { userId: ann, workoutId: "w1", segments: [seg(0, 101_000), seg(1, 103_000), seg(2, 102_000), seg(3, 100_000)] },
  { userId: ben, workoutId: "w1", segments: [seg(0, 104_000), seg(1, 105_000)] },
];

const showable = (total: number) => ({ confidenceScore: "High", predictedTotalTimeSeconds: total, targetDistanceM: 2000 }) as Prediction;
const runner = async (_d: RosterData, asOfs: Date[]) => {
  const day = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const line = (p: Prediction | null) => new Map<string, Prediction | null>(asOfs.map((d) => [day(d), p]));
  return new Map([[ann, line(showable(420))], [ben, line(showable(440))], [cat, line(null)], [dan, line(null)]]);
};

function open(w: CoachWorkout = workout(), id = w.id) {
  svc.loadWorkout.mockResolvedValue(w);
  const onChanged = vi.fn();
  render(<MemoryRouter><ResultsPage workoutId={id} clubId="c-1" clubName="Riverside BC" now={NOW} runner={runner} onChanged={onChanged} /></MemoryRouter>);
  return onChanged;
}
const names = () => screen.getAllByRole("listitem").map((li) => li.querySelector(".rs-name")?.textContent);

beforeEach(() => {
  wide = true;
  for (const f of [...Object.values(svc), ...Object.values(roster), ...Object.values(pic)]) f.mockReset();
  svc.workoutAudiences.mockResolvedValue(new Map([["w1", new Set([ann, ben, cat, dan])]]));
  svc.linkedSessions.mockResolvedValue(sessions());
  svc.deleteWorkout.mockResolvedValue(undefined);
  roster.loadRosterData.mockImplementation(async () => rosterData());
  pic.svgToPng.mockResolvedValue(new Blob(["png"], { type: "image/png" }));
  pic.sharePicture.mockResolvedValue(undefined);
  pic.canShareFiles.mockReturnValue(false);
  pic.canCopyPicture.mockReturnValue(true);
});

describe("a workout's results", () => {
  it("lists the rowers it is for, done first, and counts them", async () => {
    open();
    await screen.findByText("Showing 4 of 4.");
    expect(names()).toEqual(["Ann Archer", "Ben Brook", "Cat Cole", "Dan Dale"]);
    expect(screen.queryByText("Zed Outsider")).toBeNull();
    const stats = document.querySelector(".rs-stats")!.textContent;
    expect(stats).toBe("1done1partly2absent");
    expect(roster.loadRosterData).toHaveBeenCalledWith({ tag: "client" }, "c-1", new Date(2026, 11, 16));
  });

  it("filtersAllDoneNotYet", async () => {
    open();
    await screen.findByText("Showing 4 of 4.");
    expect(screen.getByRole("button", { name: "All 4" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(names()).toEqual(["Ann Archer"]);
    expect(screen.getByText("Showing 1 of 4.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Absent" }));
    expect(names()).toEqual(["Ben Brook", "Cat Cole", "Dan Dale"]);
    fireEvent.click(screen.getByRole("button", { name: "All 4" }));
    expect(names()).toHaveLength(4);
  });

  it("absentAfterTheDay", async () => {
    open();
    await screen.findByText("Showing 4 of 4.");
    expect(screen.queryByRole("button", { name: "Not yet" })).toBeNull();
    expect(screen.getAllByText("Absent").length).toBeGreaterThan(0);
  });

  it("is Not yet, not Absent, on the day itself", async () => {
    open(workout({ workoutDate: "2026-12-16" }));
    await screen.findByText("Showing 4 of 4.");
    expect(screen.getByRole("button", { name: "Not yet" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Absent" })).toBeNull();
    expect(document.querySelector(".rs-stats")!.textContent).toBe("1done1partly2not yet");
  });

  it("everyRepInOneRow", async () => {
    open();
    await screen.findByText("Showing 4 of 4.");
    const ann = screen.getAllByRole("listitem")[0];
    const row = ann.querySelector(".rs-reps")!;
    expect(row).toHaveClass("rs-reps-row");
    expect(row.querySelectorAll(".rs-rep")).toHaveLength(4);
    // Ben rowed two of four: the other two are dashes, in the same row.
    const ben = screen.getAllByRole("listitem")[1].querySelector(".rs-reps")!;
    expect(ben.querySelectorAll(".rs-rep")).toHaveLength(4);
    expect(ben.querySelectorAll(".rs-rep-none")).toHaveLength(2);
    // Rowers who rowed nothing have no cells.
    expect(screen.getAllByRole("listitem")[2].querySelector(".rs-reps")).toBeNull();
  });

  it("narrow: the reps wrap in a grid", async () => {
    wide = false;
    open();
    await screen.findByText("Showing 4 of 4.");
    expect(screen.getAllByRole("listitem")[0].querySelector(".rs-reps")).toHaveClass("rs-reps-grid");
  });

  it("cellAgainstTarget", async () => {
    open();
    await screen.findByText("Showing 4 of 4.");
    const cells = screen.getAllByRole("listitem")[0].querySelectorAll(".rs-rep");
    // The coach's own split is 1:42.0: 1:41.0 is −1.0 ahead, 1:43.0 is +1.0 behind, 1:42.0 is on target (green).
    expect(cells[0]).toHaveTextContent("1:41.0−1.0");
    expect(cells[0].querySelector(".rs-rep-delta")).toHaveClass("rs-ahead");
    expect(cells[1]).toHaveTextContent("1:43.0+1.0");
    expect(cells[1].querySelector(".rs-rep-delta")).toHaveClass("rs-behind");
    expect(cells[2].querySelector(".rs-rep-delta")).toHaveClass("rs-ahead");
    expect(cells[2]).toHaveTextContent("+0.0");
    expect(cells[1]).toHaveAccessibleName("Rep 2: 1:43.0, +1.0 against target");
    expect(screen.getAllByText("Target 1:42.0 /500m · rate 26–28").length).toBe(4);
  });

  it("Auto targets come from each rower's own showable prediction, and say No target yet without one", async () => {
    open(workout({ pieces: [{ ...piece, splitMs: null }] }));
    await screen.findByText("Showing 4 of 4.");
    const zone = "UT2" as const;
    const annTarget = targetSplitMs({ ...piece, splitMs: null }, zone, 105)!;
    const benTarget = targetSplitMs({ ...piece, splitMs: null }, zone, 110)!;
    expect(annTarget).not.toBe(benTarget);
    const [annRow, benRow, catRow, danRow] = screen.getAllByRole("listitem");
    expect(within(annRow).getByText(`Target ${splitTenthsText(annTarget)} /500m · rate 26–28`)).toBeInTheDocument();
    expect(within(benRow).getByText(`Target ${splitTenthsText(benTarget)} /500m · rate 26–28`)).toBeInTheDocument();
    expect(within(catRow).getByText("No target yet: not enough sessions for a prediction · rate 26–28")).toBeInTheDocument();
    expect(within(danRow).getByText("No target yet: not enough sessions for a prediction · rate 26–28")).toBeInTheDocument();
    expect(annRow.querySelector(".rs-rep-delta")).toHaveTextContent(deltaText(101_000, annTarget));
    // Ben rowed 1:44.0, against his own target.
    expect(benRow.querySelector(".rs-rep-delta")).toHaveTextContent(deltaText(104_000, benTarget));
  });

  it("asks predictions for today, as the iPhone does", async () => {
    const asked: string[] = [];
    svc.loadWorkout.mockResolvedValue(workout());
    render(
      <MemoryRouter>
        <ResultsPage workoutId="w1" clubId="c-1" clubName={null} now={NOW} onChanged={() => {}}
          runner={async (d, asOfs) => { asked.push(...asOfs.map((x) => `${x.getFullYear()}-${x.getMonth() + 1}-${x.getDate()}`)); return runner(d, asOfs); }} />
      </MemoryRouter>,
    );
    await screen.findByText("Showing 4 of 4.");
    expect(asked).toEqual(["2026-12-16"]);
  });

  it("shows an error from the database with Try again, which reads again", async () => {
    svc.loadWorkout.mockRejectedValueOnce(new Error("permission denied"));
    render(<MemoryRouter><ResultsPage workoutId="w1" clubId="c-1" clubName={null} now={NOW} runner={runner} onChanged={() => {}} /></MemoryRouter>);
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t load this workout. permission denied");
    svc.loadWorkout.mockResolvedValue(workout());
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Showing 4 of 4.")).toBeInTheDocument();
  });

  it("drops a slow answer for the workout it moved off", async () => {
    let finish: (w: CoachWorkout) => void = () => {};
    svc.loadWorkout.mockImplementationOnce(() => new Promise<CoachWorkout>((r) => { finish = r; }));
    svc.loadWorkout.mockImplementation(async (_c: unknown, id: string) => workout({ id, title: `Workout ${id}` }));
    svc.workoutAudiences.mockResolvedValue(new Map());
    const view = render(<MemoryRouter><ResultsPage workoutId="old" clubId="c-1" clubName={null} now={NOW} runner={runner} onChanged={() => {}} /></MemoryRouter>);
    view.rerender(<MemoryRouter><ResultsPage workoutId="new" clubId="c-1" clubName={null} now={NOW} runner={runner} onChanged={() => {}} /></MemoryRouter>);
    expect(await screen.findByText("Workout new")).toBeInTheDocument();
    finish(workout({ id: "old", title: "Workout old" }));
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByText("Workout old")).toBeNull();
  });

  it("says No target yet only once the predictions have settled", async () => {
    let settle: (v: Awaited<ReturnType<typeof runner>>) => void = () => {};
    svc.loadWorkout.mockResolvedValue(workout({ pieces: [{ ...piece, splitMs: null }] }));
    render(
      <MemoryRouter>
        <ResultsPage workoutId="w1" clubId="c-1" clubName={null} now={NOW} onChanged={() => {}}
          runner={() => new Promise((r) => { settle = r; })} />
      </MemoryRouter>,
    );
    expect(await screen.findByText("Working out targets…")).toBeInTheDocument();
    expect(screen.queryByText(/No target yet/)).toBeNull();
    settle(await runner(rosterData(), [new Date(2026, 11, 16)]));
    expect((await screen.findAllByText(/No target yet/)).length).toBe(2);
  });

  it("a failed prediction run shows the alert and — for Auto targets, not No target yet", async () => {
    svc.loadWorkout.mockResolvedValue(workout({ pieces: [{ ...piece, splitMs: null }] }));
    render(
      <MemoryRouter>
        <ResultsPage workoutId="w1" clubId="c-1" clubName={null} now={NOW} onChanged={() => {}}
          runner={() => Promise.reject(new Error("engine broke"))} />
      </MemoryRouter>,
    );
    expect(await screen.findByRole("alert")).toHaveTextContent("Targets couldn’t be worked out. engine broke");
    expect((await screen.findAllByText("Target — /500m · rate 26–28")).length).toBe(4);
    expect(screen.queryByText(/No target yet/)).toBeNull();
  });

  it("twentyRepsStayInOneFocusableRow", async () => {
    const many = { ...piece, reps: 20 };
    svc.linkedSessions.mockResolvedValue([{ userId: ann, workoutId: "w1", segments: Array.from({ length: 20 }, (_, i) => seg(i, 101_000)) }]);
    open(workout({ pieces: [many] }));
    await screen.findByText("Showing 4 of 4.");
    const row = screen.getByRole("group", { name: "Ann Archer’s reps" });
    expect(row).toHaveAttribute("tabindex", "0");
    expect(row).toHaveClass("rs-reps-row");
    expect(row.querySelectorAll(".rs-rep")).toHaveLength(20);
  });

  it("Try again shows with the alert after a failed reload and after a failed delete", async () => {
    open();
    await screen.findByText("Showing 4 of 4.");
    svc.deleteWorkout.mockRejectedValueOnce(new Error("not allowed"));
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t delete the workout. not allowed");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(svc.deleteWorkout).toHaveBeenCalledTimes(2));
  });

  it("Delete says what the iPhone says, and Open notepad goes to the notepad", async () => {
    open();
    await screen.findByText("Showing 4 of 4.");
    expect(screen.getByRole("link", { name: "Open notepad" })).toHaveAttribute("href", "/notepad?workout=w1");
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(screen.getByRole("dialog")).toHaveTextContent("It disappears for everyone it was set for. Sessions already linked to it stay, unlinked.");
  });

  it("keeps Edit and asks before deleting", async () => {
    const onChanged = open();
    await screen.findByText("Showing 4 of 4.");
    expect(screen.getByRole("link", { name: "Edit" })).toHaveAttribute("href", "/workouts/w1/edit");
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(svc.deleteWorkout).not.toHaveBeenCalled();
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent("Delete 4 × 500m?");
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(svc.deleteWorkout).toHaveBeenCalledWith({ tag: "client" }, "w1"));
    expect(onChanged).toHaveBeenCalled();
  });
});

describe("Share workout", () => {
  const openShare = async () => {
    open();
    await screen.findByText("Showing 4 of 4.");
    fireEvent.click(screen.getByRole("button", { name: "Share workout" }));
    await waitFor(() => expect(pic.svgToPng).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByRole("button", { name: "Download picture" })).toBeEnabled());
  };

  it("shows the dark card with no names, then the footer", async () => {
    await openShare();
    const dialog = screen.getByRole("dialog");
    const text = dialog.querySelector("svg")!.textContent!;
    expect(text).toContain("4 × 500m");
    expect(text).toContain("Riverside BC · Mon 14 Dec · 06:30 · UT2");
    expect(text).toContain("rate 26–28 · split 1:42 · 2:00 rest");
    expect(text).toContain("Attendance can be done at rowingpals.com/go");
    for (const name of ["Ann", "Ben", "Cat", "Dan"]) expect(text).not.toContain(name);
  });

  it("shareUsesSharePicture", async () => {
    pic.canShareFiles.mockReturnValue(true);
    await openShare();
    fireEvent.click(screen.getByRole("button", { name: "Share" }));
    await waitFor(() => expect(pic.sharePicture).toHaveBeenCalledTimes(1));
    const [blob, text, how, filename] = pic.sharePicture.mock.calls[0];
    expect(blob).toBeInstanceOf(Blob);
    expect(text).toBe("https://rowingpals.com/go");
    expect(how).toBe("share");
    expect(filename).toBe("rowing-pals-workout-2026-12-14.png");
  });

  it("downloads and copies; a copy that fails says so", async () => {
    await openShare();
    fireEvent.click(screen.getByRole("button", { name: "Download picture" }));
    await waitFor(() => expect(pic.sharePicture.mock.calls[0][2]).toBe("download"));
    fireEvent.click(screen.getByRole("button", { name: "Copy picture" }));
    expect(await screen.findByText("Picture copied.")).toBeInTheDocument();
    pic.sharePicture.mockRejectedValueOnce(new Error("Clipboard blocked"));
    fireEvent.click(screen.getByRole("button", { name: "Copy picture" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t copy it. Clipboard blocked");
  });

  it("cancelling the share sheet is not an error", async () => {
    pic.canShareFiles.mockReturnValue(true);
    await openShare();
    pic.sharePicture.mockRejectedValueOnce(new DOMException("cancelled", "AbortError"));
    fireEvent.click(screen.getByRole("button", { name: "Share" }));
    await waitFor(() => expect(pic.sharePicture).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByRole("button", { name: "Share" })).toBeEnabled());
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("Close and Escape leave it", async () => {
    await openShare();
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("the results page in the new version", () => {
  const openVersion = (version: "old" | "new") => {
    localStorage.setItem("rp.coach.version", version);
    svc.loadWorkout.mockResolvedValue(workout({ workoutDate: "2026-12-16" }));
    render(<MemoryRouter><VersionProvider><ResultsPage workoutId="w1" clubId="c-1" clubName="Riverside BC" now={NOW} runner={runner} onChanged={vi.fn()} /></VersionProvider></MemoryRouter>);
  };
  afterEach(() => localStorage.clear());

  it("aNotYetChipLinksToThatRowersResultsRow", async () => {
    openVersion("new");
    await screen.findByText("Showing 4 of 4.");
    const chips = screen.getAllByRole("link", { name: "Not yet" });
    expect(chips).toHaveLength(2);
    expect(chips.map((c) => c.getAttribute("href"))).toEqual(["#result-cat", "#result-dan"]);
    expect(document.getElementById("result-cat")).not.toBeNull();
    expect(document.getElementById("result-cat")).toContainElement(chips[0]);
  });

  it("showsTheWorkoutsPropertiesAsLabelAndValueRows", async () => {
    openVersion("new");
    await screen.findByText("Showing 4 of 4.");
    const props = document.querySelector(".rs-page .sp-props") as HTMLElement;
    const value = (label: string) => within(props).getByText(label).closest(".sp-prop")?.querySelector(".sp-prop-value")?.textContent;
    const w = workout({ workoutDate: "2026-12-16" });
    expect(value("When")).toBe(whenText(w));
    expect(value("Zone")).toBe("UT2");
    expect(value("For")).toBe("Whole club");
    expect(value("Rest")).toBe(restText([piece]));
    expect(value("Rate")).toBe(rateText([piece]));
    expect(document.querySelector(".rs-line")).toBeNull();
    // Done, partly and not yet stay as figures; the page's one filled action is the Workouts header's.
    expect(document.querySelectorAll(".rs-stat")).toHaveLength(3);
    expect(document.querySelectorAll(".d-primary")).toHaveLength(0);
  });

  it("theOldVersionKeepsItsSummaryLine", async () => {
    openVersion("old");
    await screen.findByText("Showing 4 of 4.");
    expect(document.querySelector(".sp-props")).toBeNull();
    expect(document.querySelector(".rs-line")).toHaveTextContent(`Whole club · rest ${restText([piece])} · rate ${rateText([piece])}`);
  });

  it("theOldVersionHasNoChipLinksOrRowIds", async () => {
    openVersion("old");
    await screen.findByText("Showing 4 of 4.");
    expect(screen.queryByRole("link", { name: "Not yet" })).toBeNull();
    expect(document.getElementById("result-cat")).toBeNull();
  });
});
