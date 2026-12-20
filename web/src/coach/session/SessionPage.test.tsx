import { useEffect } from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { at, practice, water, workout } from "../rules/testFixtures";
import type { Practice } from "../rules/calendarTypes";
import { ErgSessionPage, SessionPage } from "./SessionPage";
import type { SessionAnswer, SessionData } from "./sessionModel";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({ tag: "client" }) }));
const svc = vi.hoisted(() => ({
  loadSession: vi.fn(), answerFor: vi.fn(), logReminder: vi.fn(), practiceNote: vi.fn(), notepadNote: vi.fn(),
  loadRowerNotes: vi.fn(), addRowerNote: vi.fn(), updateRowerNote: vi.fn(), deleteRowerNote: vi.fn(),
}));
vi.mock("./sessionService", () => svc);
const cal = vi.hoisted(() => ({ cancelPractice: vi.fn(), lastInSeries: vi.fn(), loadMembers: vi.fn(), loadSquads: vi.fn() }));
vi.mock("../calendar/calendarService", async (actual) => ({ ...(await actual<object>()), ...cal }));
const erg = vi.hoisted(() => ({ loadWorkout: vi.fn(), deleteWorkout: vi.fn() }));
vi.mock("../workouts/workoutService", async (actual) => ({ ...(await actual<object>()), ...erg }));
const boatsOfSessions = vi.hoisted(() => vi.fn());
const plan = vi.hoisted(() => ({ planningReady: vi.fn(), moveSession: vi.fn() }));
vi.mock("../calendar/plan/planService", () => plan);
vi.mock("../boats/boatService", async (actual) => ({ ...(await actual<object>()), boatsOfSessions }));
const boatsOpened = vi.hoisted(() => vi.fn());
// Each has its own tests.
vi.mock("../boats/CrewBoatPage", () => ({ CrewBoatPage: (p: { mode: object; back: string; withIds: string[] }) => <div data-testid="crewing">{JSON.stringify([p.mode, p.back, p.withIds])}</div> }));
vi.mock("../boats/WaterSessionPage", () => ({ WaterSessionPage: (p: { sessionId: string | null; withIds: string[] }) => { useEffect(() => void boatsOpened(), []); return <div data-testid="boats">{JSON.stringify([p.sessionId, p.withIds])}</div>; } }));
// Safety on the page has its own tests (safety/SessionSafety.test.tsx): here, only what it is given.
vi.mock("../safety/SessionSafety", () => ({
  SessionSafety: (p: { practiceId: string; isOuting: boolean; title: string }) => <div data-testid="safety">{JSON.stringify([p.practiceId, p.isOuting, p.title])}</div>,
}));
vi.mock("../calendar/RegisterTab", () => ({ RegisterTab: () => <div>The register</div> }));
vi.mock("../workouts/ResultsTab", () => ({ ResultsTab: (p: { workoutId: string; named?: boolean }) => <div data-testid="results">{JSON.stringify([p.workoutId, p.named ?? false])}</div> }));
const refresh = vi.hoisted(() => vi.fn());
vi.mock("../needs/NeedsYouContext", () => ({
  useNeedsYou: () => ({ refresh, team: { myId: "me", canManage: false, people: new Map([["pat", "Pat"], ["me", "Sam"]]) } }),
}));

const START = at(2026, 12, 16, 18);
const BEFORE = at(2026, 12, 15, 9);
const AFTER = at(2026, 12, 16, 21);
const m = (id: string, displayName: string, o = {}) => ({ id, displayName, side: null, gender: "M" as const, category: "senior" as const, ...o });
const said = (userId: string, answer: "going" | "cant" | null, o: Partial<SessionAnswer> = {}): SessionAnswer =>
  ({ practiceId: "p-1", userId, answer, reason: null, checkedInAt: null, answeredBy: null, ...o });

function session(p: Partial<Practice> = {}, o: Partial<SessionData> = {}): SessionData {
  return {
    practice: practice(START, { id: "p-1", title: "Steady", activity: "water", ...p }),
    audience: new Set(["ann", "bea", "cox", "dan"]),
    responses: [said("ann", "going", { answeredBy: "pat" }), said("bea", "cant", { reason: "Exam" }), said("cox", "going")],
    reminders: new Map([["dan", at(2026, 12, 15, 18, 2)], ["ann", at(2026, 12, 14, 8)]]),
    members: [m("ann", "Ann Archer"), m("bea", "Bea Brook", { gender: "F" }), m("cox", "Cleo Cox", { side: "cox" }), m("dan", "Dan Dale"), m("me", "Sam Coach")],
    squadText: "Whole club", waters: [], ergs: [], weekStartsOn: "monday", ...o,
  };
}

async function open(data: SessionData, { path = "/session/p-1", now = BEFORE as Date | null } = {}) {
  svc.loadSession.mockResolvedValue(data);
  const router = createMemoryRouter(
    [{ path: "/session/:id", element: <SessionPage practiceId="p-1" clubId="c-1" clubName="Riverside" now={now ?? undefined} /> }, { path: "*", element: <div>Elsewhere</div> }],
    { initialEntries: [path] },
  );
  render(<RouterProvider router={router} />);
  await screen.findByRole("navigation", { name: "Session sections" });
  return router;
}
const tabs = () => within(screen.getByRole("navigation", { name: "Session sections" })).getAllByRole("link").map((l) => l.textContent);
const current = () => document.querySelector('.rp-tab[aria-current="page"]')?.textContent;
const row = (name: string) => screen.getByText(name).closest("li")!;

beforeEach(() => {
  for (const f of [...Object.values(svc), ...Object.values(cal), ...Object.values(erg), boatsOfSessions, refresh]) f.mockReset();
  boatsOfSessions.mockResolvedValue([]);
  plan.planningReady.mockReset().mockResolvedValue(false);
  plan.moveSession.mockReset().mockResolvedValue(undefined);
  svc.answerFor.mockResolvedValue(undefined);
  svc.logReminder.mockResolvedValue(undefined);
  svc.loadRowerNotes.mockResolvedValue([]);
  const note = { load: async () => ({ text: "", stamp: null, by: null }), save: vi.fn() };
  svc.practiceNote.mockReturnValue(note);
  svc.notepadNote.mockReturnValue(note);
  cal.cancelPractice.mockResolvedValue(undefined);
});

describe("the session page", () => {
  it("saysWhatItIsWhenWhoForAndWhere", async () => {
    await open(session({}, { waters: [water(START, { id: "ws-1", practiceId: "p-1", meetAt: "Boat bay", plan: "3 × 2km" })] }));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Steady");
    expect(screen.getByText("Wed 16 Dec · 18:00–19:30 · Whole club · Boathouse")).toBeInTheDocument();
    expect(document.querySelector(".ss-kind")).toHaveTextContent("Outing");
    expect(screen.getByText("Boat bay")).toBeInTheDocument();
    expect(screen.getByText("3 × 2km")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Edit" })).toHaveAttribute("href", expect.stringContaining("back=session"));
  });

  it("eachKindHasItsTabs", async () => {
    await open(session());
    expect(tabs()).toEqual(["Who’s coming", "Boats", "Register", "Notes"]);
  });

  it("anErgSessionThatAsksHasResultsAndNoBoats", async () => {
    const own = { ...workout("18:00", "2026-12-16"), id: "w-1", practiceId: "p-1" };
    await open(session({ activity: "erg" }, { ergs: [own] }), { path: "/session/p-1?tab=results" });
    expect(tabs()).toEqual(["Who’s coming", "Register", "Results", "Notes"]);
    expect(screen.getByTestId("results")).toHaveTextContent('["w-1",false]');
    expect(screen.getByRole("link", { name: "Edit" })).toHaveAttribute("href", "/workouts/w-1/edit");
  });

  it("opensOnWhosComingBeforeTheStartAndTheRegisterAfter", async () => {
    await open(session());
    expect(current()).toBe("Who’s coming");
  });
  it("opensOnTheRegisterOnceItHasStarted", async () => {
    await open(session(), { now: AFTER });
    expect(current()).toBe("Register");
    expect(screen.getByText("The register")).toBeInTheDocument();
  });

  it("theRegisterWaitsForTheDay", async () => {
    await open(session(), { path: "/session/p-1?tab=register" });
    expect(screen.getByText("The register opens on the day: Wed 16 Dec.")).toBeInTheDocument();
  });

  it("theBoatsTabCarriesTheOutingAndTheRowersAsked", async () => {
    await open(session({}, { waters: [water(START, { id: "ws-1", practiceId: "p-1" })] }), { path: "/session/p-1?tab=boats&with=ann,bea" });
    expect(screen.getByTestId("boats")).toHaveTextContent('["ws-1",["ann","bea"]]');
  });

  it("aBoatOpensOnTheBoatsTabInPlaceOfTheList", async () => {
    await open(session({}, { waters: [water(START, { id: "ws-1", practiceId: "p-1" })] }), { path: "/session/p-1?tab=boats&outing=ws-1&boat=new&with=ann" });
    expect(screen.getByTestId("crewing")).toHaveTextContent('[{"kind":"session","sessionId":"ws-1","boatId":null},"/session/p-1?tab=boats",["ann"]]');
    expect(screen.queryByTestId("boats")).not.toBeInTheDocument();
  });

  it("aFailedLoadOffersTryAgain", async () => {
    svc.loadSession.mockRejectedValueOnce(new Error("Offline")).mockResolvedValue(session());
    render(<RouterProvider router={createMemoryRouter([{ path: "/", element: <SessionPage practiceId="p-1" clubId="c-1" clubName={null} now={BEFORE} /> }])} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t load this session. Offline");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Steady" })).toBeInTheDocument();
  });
});

describe("who's coming", () => {
  it("showsAnswersReasonsWhoSetThemAndReminders", async () => {
    await open(session());
    expect(row("Ann Archer")).toHaveTextContent("set by Pat");
    expect(row("Ann Archer")).not.toHaveTextContent("reminded");
    expect(row("Bea Brook")).toHaveTextContent("Exam");
    expect(row("Dan Dale")).toHaveTextContent("reminded Tue 18:02");
    expect(screen.getByRole("heading", { name: "Senior men · 2 of 3" })).toBeInTheDocument();
    const side = screen.getByRole("complementary", { name: "At a glance" });
    expect([...side.querySelectorAll("dd")].map((d) => d.textContent)).toEqual(["2", "1", "1", "1"]);
    expect(await within(side).findByText("No boats yet.")).toBeInTheDocument();
  });

  it("changeAnswersForARowerWithAReason", async () => {
    await open(session());
    fireEvent.click(screen.getByRole("button", { name: "Change Dan Dale’s answer" }));
    const dialog = screen.getByRole("dialog", { name: "Answer for Dan Dale" });
    fireEvent.click(within(dialog).getByRole("radio", { name: "Can’t" }));
    fireEvent.change(within(dialog).getByLabelText("Reason"), { target: { value: " Ill " } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(svc.answerFor).toHaveBeenCalledWith({ tag: "client" }, "p-1", "dan", "cant", " Ill ");
    expect(row("Dan Dale")).toHaveTextContent("Ill");
    expect(row("Dan Dale")).toHaveTextContent("set by you");
    expect(refresh).toHaveBeenCalled();
  });

  it("savingTheSameAnswerLeavesItTheRowersOwn", async () => {
    await open(session());
    fireEvent.click(screen.getByRole("button", { name: "Change Bea Brook’s answer" }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(svc.answerFor).not.toHaveBeenCalled();
    expect(row("Bea Brook")).not.toHaveTextContent("set by");
  });

  it("aFailedChangeStaysOpenAndSaysWhy", async () => {
    svc.answerFor.mockRejectedValue(new Error("This session has started."));
    await open(session());
    fireEvent.click(screen.getByRole("button", { name: "Change Dan Dale’s answer" }));
    fireEvent.click(screen.getByRole("radio", { name: "Available" }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t save the answer. This session has started.");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("changeStopsAtTheStartWithThePageLeftOpen", async () => {
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    try {
      vi.setSystemTime(at(2026, 12, 16, 17, 59));
      await open(session(), { now: null });
      expect(screen.getByRole("button", { name: "Change Dan Dale’s answer" })).toBeInTheDocument();
      act(() => {
        vi.advanceTimersByTime(61_000);
      });
      expect(screen.queryByRole("button", { name: /Change/ })).toBeNull();
      // Still on the tab they were reading.
      expect(current()).toBe("Who’s coming");
    } finally {
      vi.useRealTimers();
    }
  });

  it("remindingNotesWhenAndOnlyThoseWhoHaveNotSaid", async () => {
    await open(session({}, { reminders: new Map() }));
    const link = screen.getByRole("link", { name: "Remind the 1" });
    expect(link).toHaveAttribute("href", expect.stringContaining("wa.me"));
    fireEvent.click(link);
    expect(svc.logReminder).toHaveBeenCalledWith({ tag: "client" }, "p-1", ["dan"]);
    await waitFor(() => expect(row("Dan Dale")).toHaveTextContent("reminded"));
  });
});

describe("cancelling", () => {
  it("offersTheSeriesAndGoesBackToTheDay", async () => {
    cal.lastInSeries.mockResolvedValue({ startsAt: at(2026, 12, 30, 18), endsAt: at(2026, 12, 30, 19) });
    const inside = { ...workout("18:15", "2026-12-16"), id: "w-2" };
    const router = await open(session({ seriesId: "s-1", activity: null }, { ergs: [inside] }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel session" }));
    const dialog = await screen.findByRole("dialog", { name: "Cancel this session?" });
    expect(dialog).toHaveTextContent("The erg session in it stays set.");
    expect(within(dialog).getByRole("button", { name: /This session only/ })).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: /This and the rest of the series/ }));
    await waitFor(() => expect(cal.cancelPractice).toHaveBeenCalledWith({ tag: "client" }, "p-1", true));
    await waitFor(() => expect(router.state.location.pathname).toBe("/calendar/2026-12-16"));
  });

  it("aFailureKeepsThePage", async () => {
    cal.cancelPractice.mockRejectedValue(new Error("Offline"));
    await open(session());
    fireEvent.click(screen.getByRole("button", { name: "Cancel session" }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: /^Cancel session/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t cancel the session. Offline");
  });

  it("anErgSessionIsDeletedWithItsScores", async () => {
    erg.deleteWorkout.mockResolvedValue(undefined);
    const own = { ...workout("18:00", "2026-12-16"), id: "w-1", practiceId: "p-1" };
    await open(session({ activity: "erg" }, { ergs: [own] }));
    fireEvent.click(screen.getByRole("button", { name: "Delete erg session" }));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent("its scores and notes go with it");
    expect(dialog).toHaveTextContent("Anyone who answered is told it’s off.");
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(erg.deleteWorkout).toHaveBeenCalledWith({ tag: "client" }, "w-1"));
  });

  it("aCancelledSessionSaysSoAndOffersNeither", async () => {
    await open(session({ cancelled: true }));
    expect(document.querySelector(".ss-kind")).toHaveTextContent("Cancelled");
    expect(screen.queryByRole("link", { name: "Edit" })).toBeNull();
    expect(tabs()).toEqual(["Who’s coming", "Notes"]);
  });
});

describe("an erg session that doesn't ask", () => {
  async function openErg(w: object, path = "/session/erg/w-1") {
    erg.loadWorkout.mockResolvedValue({ ...workout("07:00", "2026-12-16"), id: "w-1", audience: "club", ...w });
    cal.loadSquads.mockResolvedValue([]);
    cal.loadMembers.mockResolvedValue([]);
    const router = createMemoryRouter(
      [{ path: "/session/erg/:id", element: <ErgSessionPage workoutId="w-1" clubId="c-1" clubName={null} now={BEFORE} /> }, { path: "*", element: <div>Elsewhere</div> }], { initialEntries: [path] },
    );
    render(<RouterProvider router={router} />);
    return router;
  }

  it("hasResultsAndNotes", async () => {
    await openErg({});
    expect(await screen.findByTestId("results")).toHaveTextContent('["w-1",false]');
    expect(tabs()).toEqual(["Results", "Notes"]);
    expect(screen.getByText("Wed 16 Dec · 07:00 · Whole club")).toBeInTheDocument();
  });

  it("oneThatAsksOpensAsItsSession", async () => {
    const router = await openErg({ practiceId: "p-9" }, "/session/erg/w-1?tab=results");
    expect(await screen.findByText("Elsewhere")).toBeInTheDocument();
    expect(router.state.location.pathname + router.state.location.search).toBe("/session/p-9?tab=results");
  });
});

describe("Move to… (decision 133)", () => {
  beforeEach(() => void plan.planningReady.mockResolvedValue(true));

  it("saysWhatMovesAndReadsThePageAgain", async () => {
    boatsOfSessions.mockResolvedValue([{ id: "b", sessionId: "ws-1", name: "Isis", boatType: "4+", sentAt: BEFORE, seats: [] }]);
    await open(session({}, { waters: [water(START, { id: "ws-1", practiceId: "p-1" })] }));
    fireEvent.click(await screen.findByRole("button", { name: "Move to…" }));
    const dialog = await screen.findByRole("dialog", { name: "Move Steady" });
    fireEvent.change(within(dialog).getByLabelText("New day"), { target: { value: "2026-12-18" } });
    expect(dialog).toHaveTextContent("3 rowers have answered. They’ll be asked again.");
    const reads = svc.loadSession.mock.calls.length;
    fireEvent.click(within(dialog).getByRole("button", { name: "Move" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(plan.moveSession.mock.calls[0].slice(1)).toEqual([expect.objectContaining({ id: "p-1", kind: "practice", publishedBoats: 1 }), at(2026, 12, 18), false]);
    await waitFor(() => expect(svc.loadSession.mock.calls.length).toBeGreaterThan(reads));
  });

  it("isNotThereOnceItHasStarted", async () => {
    await open(session(), { now: AFTER });
    await waitFor(() => expect(plan.planningReady).toHaveBeenCalled());
    expect(screen.queryByRole("button", { name: "Move to…" })).toBeNull();
  });

  it("onTheBoatsTabReadsTheBoatsAgainForTheNewDay", async () => {
    boatsOpened.mockReset();
    await open(session(), { path: "/session/p-1?tab=boats" });
    expect(boatsOpened).toHaveBeenCalledTimes(1);
    fireEvent.click(await screen.findByRole("button", { name: "Move to…" }));
    const dialog = await screen.findByRole("dialog", { name: "Move Steady" });
    fireEvent.change(within(dialog).getByLabelText("New day"), { target: { value: "2026-12-18" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Move" }));
    await waitFor(() => expect(boatsOpened).toHaveBeenCalledTimes(2));
  });

  it("isNotThereWithABoatOpen", async () => {
    await open(session({}, { waters: [water(START, { id: "ws-1", practiceId: "p-1" })] }), { path: "/session/p-1?tab=boats&outing=ws-1&boat=b" });
    await waitFor(() => expect(plan.planningReady).toHaveBeenCalled());
    await act(async () => {});
    expect(screen.getByTestId("crewing")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Move to…" })).toBeNull();
  });
});

describe("safety (decision 137)", () => {
  it("anOutingGetsTheWaterFlagAndLaunchDriverAndAnyOtherSessionJustTheIncidentReport", async () => {
    await open(session());
    expect(screen.getByTestId("safety")).toHaveTextContent(JSON.stringify(["p-1", true, "Steady"]));
  });

  it("aGymSessionIsNotAnOuting", async () => {
    await open(session({ activity: null, kind: "weights", title: "Circuits" }));
    expect(screen.getByTestId("safety")).toHaveTextContent(JSON.stringify(["p-1", false, "Circuits"]));
  });
});
