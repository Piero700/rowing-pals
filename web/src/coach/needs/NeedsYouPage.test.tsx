import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { at, practice } from "../rules/testFixtures";
import { CoachShell } from "../shell/CoachShell";
import { NeedsYouProvider } from "./NeedsYouContext";
import { NeedsYouPage } from "./NeedsYouPage";
import type { Prediction } from "../../paceEngine/prediction";
import type { SquadPredictions } from "../predictions/computePredictions";
import type { RosterData, RosterProfile } from "../predictions/rosterData";
import type { PredictionRunner } from "../predictions/usePredictions";
import type { NeedsWeekData } from "./needsYouRules";
import { mark, member, nextWeekFor, pastFour, TODAY, weekData } from "./testData";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({}) }));
vi.mock("../shell/useWide", () => ({ useWide: () => true }));
const loadNeedsWeek = vi.fn();
const loadNeedsProgress = vi.fn();
vi.mock("./needsYouService", () => ({
  loadNeedsWeek: (...a: unknown[]) => loadNeedsWeek(...a), loadNeedsProgress: (...a: unknown[]) => loadNeedsProgress(...a),
}));

const emptyRoster = (o: Partial<RosterData> = {}): RosterData => ({
  profiles: [], squads: [], totals: [], sessions: [], twoKs: [], privateDetails: {}, declaredBests: [], ...o,
});
const rosterProfile = (id: string, name: string): RosterProfile => ({
  id, display_name: name, avatar_path: null, category: "senior", gender: "M", is_private: false, is_coach: false, weekly_target_m: 0, created_at: "2026-01-01",
});
/** A stable runner: usePredictions runs again when the runner changes. */
let predictions: SquadPredictions = new Map();
const runner: PredictionRunner = () => Promise.resolve(predictions);

/** Ben hasn't answered; Amy has missed all four past practices. Tom answered and came to all four. */
function club(): NeedsWeekData {
  const past = pastFour();
  const { nextWeek } = nextWeekFor(["ben", "tom", "amy"], [["tom", "going"], ["amy", "cant"]]);
  return weekData({
    members: [member("ben", "Ben Carter"), member("tom", "Tom Ashworth"), member("amy", "Amy Moss", "F", "novice")],
    nextWeek, practices: past,
    marks: [...past.map((p) => mark(p, "tom", "present")), ...past.map((p) => mark(p, "amy", "absent"))],
  });
}

function open(data: NeedsWeekData = club()) {
  loadNeedsWeek.mockResolvedValue(data);
  return render(
    <MemoryRouter initialEntries={["/"]}>
      <NeedsYouProvider clubId="c-1" now={TODAY} runner={runner}>
        <Routes>
          <Route path="/" element={<NeedsYouPage />} />
        </Routes>
      </NeedsYouProvider>
    </MemoryRouter>,
  );
}

const lines = () => screen.queryAllByRole("listitem");

beforeEach(() => {
  localStorage.clear();
  loadNeedsWeek.mockReset();
  loadNeedsProgress.mockReset();
  loadNeedsProgress.mockResolvedValue(emptyRoster());
  predictions = new Map();
});

describe("Needs you", () => {
  test("listsEveryLineWithItsFix", async () => {
    open();
    await screen.findByText("Ben Carter");
    expect(lines().map((l) => l.textContent?.replace(/\s+/g, " "))).toEqual([
      expect.stringMatching(/Ben Carter.*Hasn’t said if they can come next week.*Remind/),
      expect.stringMatching(/Amy Moss.*Came to 0% of practices in the last 4 weeks.*Open rower/),
    ]);
    expect(screen.getByRole("link", { name: "Remind" })).toHaveAttribute(
      "href", `https://wa.me/?text=${encodeURIComponent("Hi Ben, can you say which practices you can make next week? rowingpals.com/go")}`,
    );
    expect(screen.getByRole("link", { name: "Open rower" })).toHaveAttribute("href", "/rowers/amy");
  });

  test("totalsFilter", async () => {
    open();
    await screen.findByText("Ben Carter");
    // The totals: Answered next week "2 of 3".
    const total = screen.getByRole("button", { name: /Answered next week/ });
    expect(total).toHaveTextContent("2 of 3");
    fireEvent.click(total);
    expect(lines()).toHaveLength(1);
    expect(lines()[0]).toHaveTextContent("Ben Carter");
    expect(total).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: /Attendance/ }));
    expect(lines()).toHaveLength(1);
    expect(lines()[0]).toHaveTextContent("Amy Moss");
    // Tapping the picked total again shows everything.
    fireEvent.click(screen.getByRole("button", { name: /Attendance/ }));
    expect(lines()).toHaveLength(2);
  });

  test("chipsCountTheirLines", async () => {
    open();
    await screen.findByText("Ben Carter");
    await waitFor(() => {
      expect(within(screen.getByRole("group", { name: "Show" })).getAllByRole("button").map((b) => b.textContent))
        .toEqual(["All · 2", "Not answered · 1", "Coming less · 1", "Not improving · 0", "Empty seats · 0"]);
    });

  });

  test("doneTodayUndo", async () => {
    open();
    await screen.findByText("Ben Carter");
    fireEvent.click(screen.getByRole("button", { name: /Mark done: Ben Carter/ }));
    expect(lines()).toHaveLength(1);
    expect(screen.getByText("Done today: 1")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /All · 1/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(lines()).toHaveLength(2);
    expect(screen.queryByText(/Done today/)).not.toBeInTheDocument();
  });

  test("aTickLastsTheDayAcrossAReload", async () => {
    const first = open();
    await screen.findByText("Ben Carter");
    fireEvent.click(screen.getByRole("button", { name: /Mark done: Ben Carter/ }));
    first.unmount();
    open();
    await screen.findByText("Amy Moss");
    expect(screen.queryByText("Ben Carter")).not.toBeInTheDocument();
    expect(screen.getByText("Done today: 1")).toBeInTheDocument();
  });

  test("nothingLeftSaysSo", async () => {
    open(weekData());
    expect(await screen.findByText("Nothing left here. Nice work.")).toBeInTheDocument();
  });

  test("tappingALineOpensItsFacts", async () => {
    open();
    await screen.findByText("Amy Moss");
    fireEvent.click(screen.getByRole("button", { name: /^Amy Moss/ }));
    const facts = screen.getAllByRole("term")[0];
    expect(facts).toHaveTextContent("Attendance · 4 wks");
    expect(facts.nextElementSibling).toHaveTextContent("0%");
  });

  test("nextWeekAmberUnderHalf", async () => {
    // 2 of 4 can come: not under half. 1 of 4: amber.
    const half = practice(at(2026, 12, 15, 6, 30), { title: "Water" });
    const low = practice(at(2026, 12, 16, 17, 30), { title: "Erg" });
    const ids = ["a", "b", "c", "d"];
    const going = (p: typeof half, users: string[]) => users.map((u) => ({ practiceId: p.id, userId: u, answer: "going" as const, reason: null, checkedInAt: null }));
    open(weekData({
      members: ids.map((id) => member(id, id.toUpperCase())),
      nextWeek: {
        practices: [half, low],
        audiences: { [half.id]: new Set(ids), [low.id]: new Set(ids) },
        responses: { [half.id]: going(half, ["a", "b"]), [low.id]: going(low, ["a"]) },
      },
    }));
    const week = await screen.findByRole("complementary", { name: "Next week" });
    expect(within(week).getByText("can come, of 4")).toBeInTheDocument();
    const ok = within(week).getByLabelText("2 of 4 can come");
    const amber = within(week).getByLabelText("1 of 4 can come, fewer than half");
    expect(ok).not.toHaveClass("ny-warn");
    expect(amber).toHaveClass("ny-warn");
    expect(within(week).getAllByText("Rest day")).toHaveLength(5);
  });

  test("remindAllNamesEveryone", async () => {
    const { nextWeek } = nextWeekFor(["ben", "tom", "amy"]);
    open(weekData({ members: [member("ben", "Ben Carter"), member("tom", "Tom Ashworth"), member("amy", "Amy Moss", "F")], nextWeek }));
    await screen.findByText("Ben Carter");
    expect(screen.queryByRole("link", { name: "Remind all" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Not answered/ }));
    const all = screen.getByRole("link", { name: "Remind all" });
    expect(decodeURIComponent(all.getAttribute("href")!.split("?text=")[1])).toBe(
      "Hi Ben, Tom and Amy, can you say which practices you can make next week? rowingpals.com/go",
    );
    // A ticked line is left out of the group message.
    fireEvent.click(screen.getByRole("button", { name: /Mark done: Tom Ashworth/ }));
    expect(decodeURIComponent(screen.getByRole("link", { name: "Remind all" }).getAttribute("href")!.split("?text=")[1])).toContain("Hi Ben and Amy,");
  });

  test("aLoadErrorIsShownAsItCameWithTryAgain", async () => {
    loadNeedsWeek.mockRejectedValueOnce(new Error("permission denied for table practices"));
    render(
      <MemoryRouter><NeedsYouProvider clubId="c-1" now={TODAY}><NeedsYouPage /></NeedsYouProvider></MemoryRouter>,
    );
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t load Needs you. permission denied for table practices");
    loadNeedsWeek.mockResolvedValue(club());
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Ben Carter")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  test("sideBarCountsOpenLinesAndDropsTicked", async () => {
    loadNeedsWeek.mockResolvedValue(club());
    render(
      <MemoryRouter initialEntries={["/"]}>
        <CoachShell name="Sam" clubName="Riverside BC" clubId="c-1" />
      </MemoryRouter>,
    );
    const nav = screen.getByRole("navigation", { name: "Coach" });
    await waitFor(() => expect(within(nav).getByLabelText("2 open")).toHaveTextContent("2"));
    await screen.findByText("Ben Carter");
    fireEvent.click(screen.getByRole("button", { name: /Mark done: Ben Carter/ }));
    expect(within(nav).getByLabelText("1 open")).toBeInTheDocument();
    // One load serves the shell and the page.
    expect(loadNeedsWeek).toHaveBeenCalledTimes(1);
  });

  test("aTickStillWorksWhenStorageIsBlocked", async () => {
    const set = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("QuotaExceededError"); });
    try {
      open();
      await screen.findByText("Ben Carter");
      fireEvent.click(screen.getByRole("button", { name: /Mark done: Ben Carter/ }));
      expect(lines()).toHaveLength(1);
      expect(screen.getByText("Done today: 1")).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Undo" }));
      expect(lines()).toHaveLength(2);
    } finally {
      set.mockRestore();
    }
  });

  test("todayMovesOnWhenTheTabComesBackTheNextDay", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(at(2026, 12, 13, 12));
      loadNeedsWeek.mockResolvedValue(club());
      render(<MemoryRouter><NeedsYouProvider clubId="c-1"><NeedsYouPage /></NeedsYouProvider></MemoryRouter>);
      await screen.findByText("Ben Carter");
      fireEvent.click(screen.getByRole("button", { name: /Mark done: Ben Carter/ }));
      expect(lines()).toHaveLength(1);
      vi.setSystemTime(at(2026, 12, 14, 9));
      fireEvent(document, new Event("visibilitychange"));
      await waitFor(() => expect(loadNeedsWeek).toHaveBeenCalledTimes(2));
      expect(loadNeedsWeek.mock.calls[1][2]).toEqual(at(2026, 12, 14, 9));
      // Yesterday's tick is gone, and the header is for the new day.
      await waitFor(() => expect(lines()).toHaveLength(2));
      expect(screen.getByText(/Mon 14 Dec · planning Mon 21 Dec/)).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  test("afterARefreshErrorTheOldLinesAreGone", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(at(2026, 12, 13, 12));
      loadNeedsWeek.mockResolvedValue(club());
      render(<MemoryRouter><NeedsYouProvider clubId="c-1"><NeedsYouPage /></NeedsYouProvider></MemoryRouter>);
      await screen.findByText("Ben Carter");
      loadNeedsWeek.mockRejectedValueOnce(new Error("offline"));
      vi.setSystemTime(at(2026, 12, 14, 9));
      fireEvent(document, new Event("visibilitychange"));
      expect(await screen.findByRole("alert")).toHaveTextContent("offline");
      expect(screen.queryByText("Ben Carter")).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  test("onlyTheLatestLoadApplies", async () => {
    let release: (d: NeedsWeekData) => void = () => {};
    loadNeedsWeek.mockReturnValueOnce(new Promise<NeedsWeekData>((r) => { release = r; }));
    const view = render(
      <MemoryRouter><NeedsYouProvider clubId="c-1" now={TODAY}><NeedsYouPage /></NeedsYouProvider></MemoryRouter>,
    );
    // A second club's provider (the club changed) loads at once; the slow first answer arrives late and is dropped.
    loadNeedsWeek.mockResolvedValueOnce(weekData());
    view.rerender(
      <MemoryRouter><NeedsYouProvider clubId="c-2" now={TODAY}><NeedsYouPage /></NeedsYouProvider></MemoryRouter>,
    );
    expect(await screen.findByText("Nothing left here. Nice work.")).toBeInTheDocument();
    release(club());
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByText("Ben Carter")).not.toBeInTheDocument();
  });
});

const pred = (split: number, confidenceScore = "High") => ({ confidenceScore, predictedTotalTimeSeconds: split * 4 }) as unknown as Prediction;

describe("Needs you: progress lines", () => {
  const ben = rosterProfile("ben", "Ben Carter");
  const eve = rosterProfile("eve", "Eve Hall");
  const post = (id: string) => ({ user_id: id, session_date: "2026-12-10" }) as unknown as RosterData["sessions"][number];

  test("noFasterAndNoErgPostsLinesWithTheirFixesAndTheTotal", async () => {
    loadNeedsProgress.mockResolvedValue(emptyRoster({ profiles: [ben, eve, rosterProfile("zed", "Zed Fox")], sessions: [post("ben"), post("eve")] }));
    predictions = new Map([
      ["ben", new Map([["2026-11-16", pred(104)], ["2026-12-13", pred(104.4)]])],
      ["eve", new Map([["2026-11-16", pred(104)], ["2026-12-13", pred(103)]])],
    ]);
    open(weekData({ members: [member("ben", "Ben Carter"), member("eve", "Eve Hall"), member("zed", "Zed Fox")] }));
    expect(await screen.findByText("No faster in 4 weeks (+0.4 s/500m)")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "See pieces" })).toHaveAttribute("href", "/compare?with=ben&pieces=1");
    expect(screen.getByRole("link", { name: "Add a test score" })).toHaveAttribute("href", "/rowers/zed/test/new");
    expect(screen.getByRole("button", { name: /Getting faster/ })).toHaveTextContent("1 of 2");
    expect(screen.getByRole("button", { name: /Not improving · 2/ })).toBeInTheDocument();
    // Not improving shows both; ticking one is remembered under the club's prefix like the other lines.
    fireEvent.click(screen.getByRole("button", { name: /Not improving/ }));
    expect(lines()).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: /Mark done: Zed Fox/ }));
    expect(JSON.parse(localStorage.getItem("rowingpals.coach.needsYouDone") ?? "{}").keys).toEqual(["c-1:noErgPosts:zed"]);
  });

  test("progressLinesWaitForPredictionsInsteadOfFlashingWrongOnes", async () => {
    loadNeedsProgress.mockResolvedValue(emptyRoster({ profiles: [rosterProfile("zed", "Zed Fox")] }));
    let release: (p: SquadPredictions) => void = () => {};
    const slow: PredictionRunner = () => new Promise((r) => { release = r; });
    loadNeedsWeek.mockResolvedValue(club());
    render(<MemoryRouter><NeedsYouProvider clubId="c-1" now={TODAY} runner={slow}><NeedsYouPage /></NeedsYouProvider></MemoryRouter>);
    await screen.findByText("Ben Carter");
    expect(screen.getByText("Working out who isn’t getting faster…")).toBeInTheDocument();
    expect(screen.queryByText("Zed Fox")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Getting faster/ })).toHaveTextContent("Working out predictions…");
    release(new Map());
    expect(await screen.findByText("Zed Fox")).toBeInTheDocument();
  });

  test("aFailedPredictionRunShowsANoteKeepsTheWeekAndStillListsNoErgPosts", async () => {
    loadNeedsProgress.mockResolvedValue(emptyRoster({ profiles: [rosterProfile("zed", "Zed Fox")] }));
    const failing: PredictionRunner = () => Promise.reject(new Error("worker crashed"));
    loadNeedsWeek.mockResolvedValue(club());
    render(<MemoryRouter><NeedsYouProvider clubId="c-1" now={TODAY} runner={failing}><NeedsYouPage /></NeedsYouProvider></MemoryRouter>);
    expect(await screen.findByText("Zed Fox")).toBeInTheDocument();
    expect(screen.getByText("Ben Carter")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Predictions couldn’t be worked out, so who isn’t getting faster isn’t shown. worker crashed");
    expect(screen.getByRole("button", { name: /Getting faster/ })).toHaveTextContent("Couldn’t be worked out");
  });

  test("aFailedTestScoresReadHidesNoErgPostsAndSaysSo", async () => {
    loadNeedsProgress.mockResolvedValue(emptyRoster({ profiles: [rosterProfile("zed", "Zed Fox")], declaredBestsFailed: true }));
    open();
    expect(await screen.findByRole("alert")).toHaveTextContent("Test scores couldn’t be read, so No erg posts is hidden.");
    expect(screen.queryByText("Zed Fox")).not.toBeInTheDocument();
  });

  test("atMidnightProgressIsWorkedOutAgainNotReadAsNoPredictions", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(at(2026, 12, 13, 12));
      loadNeedsWeek.mockResolvedValue(club());
      loadNeedsProgress.mockResolvedValue(emptyRoster({ profiles: [rosterProfile("ben", "Ben Carter")], sessions: [post("ben")] }));
      predictions = new Map([["ben", new Map([["2026-11-16", pred(104)], ["2026-12-13", pred(103)]])]]);
      render(<MemoryRouter><NeedsYouProvider clubId="c-1" runner={runner}><NeedsYouPage /></NeedsYouProvider></MemoryRouter>);
      expect(await screen.findByRole("button", { name: /Getting faster/ })).toHaveTextContent("1 of 1");
      loadNeedsProgress.mockReturnValue(new Promise(() => {}));
      vi.setSystemTime(at(2026, 12, 14, 9));
      fireEvent(document, new Event("visibilitychange"));
      await waitFor(() => expect(screen.getByRole("button", { name: /Getting faster/ })).toHaveTextContent("Working out predictions…"));
    } finally {
      vi.useRealTimers();
    }
  });

  test("aFailedRosterReadShowsANoteAndKeepsTheWeekLines", async () => {
    loadNeedsProgress.mockRejectedValue(new Error("roster offline"));
    open();
    expect(await screen.findByText("Ben Carter")).toBeInTheDocument();
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t work out who isn’t getting faster or has no erg posts. roster offline");
    expect(screen.getByRole("button", { name: /Getting faster/ })).toHaveTextContent("Couldn’t be worked out");
    // The chip never reads 0 as if all were fine while the answer is missing.
    expect(screen.getByRole("button", { name: /Not improving/ })).toHaveTextContent("Not improving · –");
    expect(screen.getByText("Amy Moss")).toBeInTheDocument();
  });
});

describe("Needs you: boat lines", () => {
  const session = { id: "s1", clubId: "c", practiceId: null, eventId: null, title: "Water", startsAt: at(2026, 12, 14, 6, 30), endsAt: at(2026, 12, 14, 8), meetAt: null, plan: null, createdBy: null };
  const boat = { id: "b1", sessionId: "s1", position: 0, name: "Four A", boatType: "4-" as const, rigging: "stroke" as const, sides: null, savedBoatId: null, sentAt: null, colour: null, seats: [{ seat: 1, userId: "ben" }] };

  test("aBoatWithEmptySeatsLinksToCrewingAndAnUncrewedSessionToTheSession", async () => {
    open({ ...weekData(), water: { sessions: [session, { ...session, id: "s2", title: "Erg" }], boats: [boat] } });
    expect(await screen.findByText("Four A")).toBeInTheDocument();
    const links = screen.getAllByRole("link", { name: "Crew boat" });
    expect(links.map((l) => l.getAttribute("href"))).toEqual(["/boats/session/s1/boat/b1", "/boats/session/s2"]);
    expect(screen.getByText("Boats to finish")).toBeInTheDocument();
  });
});
