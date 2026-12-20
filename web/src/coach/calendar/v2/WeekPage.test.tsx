import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Link, MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { at, practice } from "../../rules/testFixtures";
import type { MonthData } from "../calendarTypes";
import { NeedsYouProvider } from "../../needs/NeedsYouContext";
import { weekData } from "../../needs/testData";
import { WeekPage } from "./WeekPage";

vi.mock("../../../lib/supabase", () => ({ getSupabase: () => ({}) }));
const loadMonth = vi.fn();
const loadNextWeek = vi.fn();
const loadMembers = vi.fn();
const loadMarksFor = vi.fn();
const lastInSeries = vi.fn();
const cancelPractice = vi.fn();
const plan = vi.hoisted(() => ({ planningReady: vi.fn(), loadCopyWeeks: vi.fn(), copySessions: vi.fn(), moveSession: vi.fn(), repeatSession: vi.fn() }));
vi.mock("../plan/planService", () => plan);
vi.mock("../calendarService", () => ({
  lastInSeries: (...a: unknown[]) => lastInSeries(...a),
  cancelPractice: (...a: unknown[]) => cancelPractice(...a),
  loadMonth: (...a: unknown[]) => loadMonth(...a),
  loadNextWeek: (...a: unknown[]) => loadNextWeek(...a),
  loadMembers: (...a: unknown[]) => loadMembers(...a),
  loadMarksFor: (...a: unknown[]) => loadMarksFor(...a),
  loadTerms: async () => [{ id: "t" }], loadWeekStart: async () => "monday",
}));
const loadNeedsWeek = vi.fn();
vi.mock("../../needs/needsYouService", () => ({ loadNeedsWeek: (...a: unknown[]) => loadNeedsWeek(...a), loadNeedsProgress: () => new Promise(() => {}) }));
vi.mock("../../needs/followUpDoneService", () => ({ loadFollowUpsDone: async () => new Map(), setFollowUpsDone: vi.fn() }));
const team = vi.hoisted(() => ({
  loadMyClubRole: vi.fn(), loadClubMembers: vi.fn(), loadSquads: vi.fn(), loadSquadCoaches: vi.fn(), loadFollowUps: vi.fn(),
}));
vi.mock("../../club/clubService", () => ({ loadMyClubRole: team.loadMyClubRole, loadClubMembers: team.loadClubMembers, loadSquads: team.loadSquads }));
vi.mock("../../club/coachingTeamService", () => ({ loadSquadCoaches: team.loadSquadCoaches, loadFollowUps: team.loadFollowUps }));
vi.mock("../../announcements/announcementService", () => ({
  loadAnnouncements: async () => [{ id: "a1", clubId: "c-1", audience: "club", squads: [], heading: "Kit day", message: null, expiresAt: new Date(2027, 0, 1), createdBy: "u-1", createdAt: new Date(2026, 11, 1) }],
  loadAuthorNames: async () => ({ "u-1": "Sarah Lin" }),
}));
vi.mock("../../club/challengeService", () => ({ loadChallenges: async () => [] }));
vi.mock("../../club/ergEventService", () => ({ loadErgEvents: async () => [] }));
vi.mock("../../boats/boatService", () => ({ boatsOfSessions: async () => [] }));
const loadClubNeeds = vi.fn(async (..._a: unknown[]): Promise<unknown[]> => []);
vi.mock("../../needs/clubNeedsService", () => ({ loadClubNeeds: (...a: unknown[]) => loadClubNeeds(...a) }));
const loadWaterFlag = vi.fn(async (..._a: unknown[]): Promise<unknown> => null);
vi.mock("../../safety/safetyService", async (original) => ({ ...(await original<object>()), loadWaterFlag: (...a: unknown[]) => loadWaterFlag(...a) }));

// Today is Friday 4 December 2026, 12:00; the week is Mon 30 Nov to Sun 6 Dec.
const NOW = at(2026, 12, 4, 12);
const emptyMonth = (): MonthData => ({
  weekStartsOn: "monday", from: at(2026, 11, 30), to: at(2027, 1, 4), practices: [], practiceAudiences: {}, responses: {},
  events: [], eventAudiences: {}, eventResponses: {}, waterSessions: [], waterBoats: {}, terms: [], workouts: [], squadNames: {},
});

function Where() {
  const l = useLocation();
  return <div data-testid="where">{l.pathname + l.search}</div>;
}
function pageFor() {
  return <WeekPage clubId="c-1" now={NOW} />;
}
const withWidth = (w: number) => Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: w });

async function open(month: MonthData, path = "/calendar/2026-12-04") {
  loadMonth.mockResolvedValue(month);
  loadNextWeek.mockResolvedValue({ practices: [], audiences: {}, responses: {} });
  render(
    <MemoryRouter initialEntries={[path]}>
      <NeedsYouProvider clubId="c-1" now={NOW}>
        <Routes>
          <Route path="/" element={pageFor()} />
          <Route path="/calendar/:day" element={pageFor()} />
          <Route path="/session/*" element={<p>The session’s page</p>} />
        </Routes>
      </NeedsYouProvider>
      <Where />
    </MemoryRouter>,
  );
  await waitFor(() => expect(document.querySelector("[aria-busy].cal-note")).toBeNull());
  if (!path.includes("session=")) await screen.findByRole("button", { name: /^Squad: / });
}

beforeEach(() => {
  withWidth(1024);
  loadWaterFlag.mockReset();
  loadClubNeeds.mockReset();
  loadClubNeeds.mockResolvedValue([]);
  loadWaterFlag.mockResolvedValue(null);
  loadMarksFor.mockReset();
  loadMarksFor.mockResolvedValue([]);
  loadNeedsWeek.mockReset();
  loadNeedsWeek.mockImplementation(async (_c: unknown, _id: unknown, _now: unknown, week: Date | null) => weekData({ from: week ?? at(2026, 11, 30) }));
  for (const fn of Object.values(plan)) fn.mockReset();
  plan.planningReady.mockResolvedValue(false);
  lastInSeries.mockReset();
  localStorage.clear();
  sessionStorage.clear();
  loadMonth.mockReset();
  loadNextWeek.mockReset();
  loadMembers.mockReset();
  loadMembers.mockResolvedValue([]);
  for (const fn of Object.values(team)) fn.mockReset();
  team.loadMyClubRole.mockResolvedValue({ id: "u-me", role: "owner" });
  team.loadClubMembers.mockResolvedValue([{ id: "u-me", displayName: "Me Coach", isCoach: true }, { id: "u-sam", displayName: "Sam", isCoach: true }]);
  team.loadSquads.mockResolvedValue([{ id: "s1", name: "Seniors", memberIds: [] }, { id: "s2", name: "Novices", memberIds: [] }]);
  team.loadSquadCoaches.mockResolvedValue(new Map());
  team.loadFollowUps.mockResolvedValue(new Map());
});

describe("WeekPage", () => {
  it("anOutingsOpenSafetyJobShowsOnItsCard", async () => {
    const p = practice(at(2026, 12, 5, 7, 0), { title: "UT2 paddle", activity: "water" });
    loadClubNeeds.mockResolvedValue([{
      kind: "launchDriver", key: `launchDriver:${p.id}`, stamp: "none", name: "UT2 paddle", text: "No launch driver yet", group: null, facts: [],
      badge: "S", fix: "open", fixLabel: "Pick a driver", to: `/session/${p.id}`, practiceId: p.id, cardNote: "No launch driver",
    }]);
    await open({ ...emptyMonth(), practices: [p], practiceAudiences: { [p.id]: new Set() } });
    const card = document.querySelector(`[data-session="${p.id}"]`) as HTMLElement;
    expect(await within(card).findByText("No launch driver")).toBeInTheDocument();
  });

  it("showsTheWaterFlagInTheHeaderOnlyWhenOneIsUp", async () => {
    loadWaterFlag.mockResolvedValue({ flag: "amber", note: "crews of 8 and 4 only", setAt: NOW, setBy: "u-me" });
    await open(emptyMonth());
    const head = document.querySelector(".cal-head") as HTMLElement;
    expect(await within(head).findByText("Water: Amber · crews of 8 and 4 only")).toBeInTheDocument();
    cleanup();
    loadWaterFlag.mockResolvedValue({ flag: null, note: null, setAt: null, setBy: null });
    await open(emptyMonth());
    await waitFor(() => expect(loadWaterFlag).toHaveBeenCalledTimes(2));
    expect(screen.queryByText(/^Water:/)).toBeNull();
  });

  it("opensOnTheWeekWithSevenDayRows", async () => {
    await open(emptyMonth());
    expect(screen.getByRole("button", { name: "Week" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Month" })).toHaveAttribute("aria-pressed", "false");
    await waitFor(() => expect(document.querySelectorAll(".wa-day")).toHaveLength(7));
    expect(screen.getAllByText("Nothing on")).toHaveLength(7);
    expect(screen.getByText(/· Today/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous week" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("This week");
    expect(screen.getByRole("button", { name: "Today" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next week" })).toBeInTheDocument();
  });

  it("showsASessionRowWithCountsAndPutsItInTheAddress", async () => {
    const p = practice(at(2026, 12, 4, 18, 0), { title: "Erg" });
    const m: MonthData = {
      ...emptyMonth(), practices: [p], practiceAudiences: { [p.id]: new Set(["a", "b", "c"]) },
      responses: { [p.id]: [{ practiceId: p.id, userId: "a", answer: "going", reason: null, checkedInAt: null }, { practiceId: p.id, userId: "b", answer: "cant", reason: null, checkedInAt: null }] },
    };
    loadMembers.mockResolvedValue([{ id: "a", displayName: "A", side: null, gender: "M", category: "senior" }]);
    await open(m);
    const row = await screen.findByRole("button", { name: /Erg/ });
    expect(within(row).getByText("✓1")).toBeInTheDocument();
    expect(within(row).getByText("✕1")).toBeInTheDocument();
    expect(within(row).getByText("?1")).toBeInTheDocument();
    expect(within(row).getByText("SM")).toBeInTheDocument();
    // Nothing is open until one is clicked.
    expect(row).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(row);
    // With no room for the panel beside the week, its own page.
    expect(screen.getByTestId("where")).toHaveTextContent(`/session/${p.id}`);
  });

  it("onAWideScreenAClickPutsItInTheAddressAndThePanelOffersItsPage", async () => {
    withWidth(1280);
    const p = practice(at(2026, 12, 4, 18, 0), { title: "Erg" });
    await open({ ...emptyMonth(), practices: [p], practiceAudiences: { [p.id]: new Set(["a"]) } });
    fireEvent.click((await screen.findAllByRole("button", { name: /Erg/ }))[0]);
    expect(screen.getByTestId("where")).toHaveTextContent(`session=${p.id}`);
    expect(await screen.findByRole("link", { name: "Open" })).toHaveAttribute("href", `/session/${p.id}`);
  });

  it("monthShowsTheGridAndIsInTheAddress", async () => {
    const p = practice(at(2026, 12, 4, 6, 30), { title: "Water" });
    const m: MonthData = { ...emptyMonth(), practices: [p], practiceAudiences: { [p.id]: new Set(["a"]) }, responses: { [p.id]: [{ practiceId: p.id, userId: "a", answer: "going", reason: null, checkedInAt: null }] } };
    await open(m);
    fireEvent.click(screen.getByRole("button", { name: "Month" }));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("December 2026");
    // Today's week is open: its sessions are cards.
    const open4 = screen.getByRole("group", { name: "Open week" });
    expect(within(open4).getByRole("button", { name: /Water/ })).toHaveTextContent("✓ 1");
    expect(screen.queryByRole("button", { name: "Previous week" })).not.toBeInTheDocument();
    expect(screen.getByTestId("where")).toHaveTextContent("view=month");
    fireEvent.click(screen.getByRole("button", { name: /16 Dec/ }));
    // Picking a day opens its week, still in the month, and the last one closes (decision 136).
    expect(screen.getByTestId("where").textContent).toBe("/calendar/2026-12-16?view=month");
    expect(screen.getByRole("button", { name: "Month" })).toHaveAttribute("aria-pressed", "true");
    expect(within(screen.getByRole("group", { name: "Open week" })).getByRole("button", { name: "Wed 16 Dec" })).toHaveAttribute("aria-current", "date");
    expect(screen.getByTitle("06:30 Water, 1 available, 0 can’t, 0 no answer")).toHaveTextContent("✓1 ✕0 ?0");
    cleanup();
    await open(m, "/");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("This week");
  });

  it("announcementsAndNextWeeksAnswersAreUnderTheMonthOnly", async () => {
    await open(emptyMonth());
    expect(screen.queryByRole("heading", { name: "Announcements" })).not.toBeInTheDocument();
    expect(loadNextWeek).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Month" }));
    expect(await screen.findByRole("heading", { name: "Announcements" })).toBeInTheDocument();
    await waitFor(() => expect(loadNextWeek).toHaveBeenCalled());
    expect(screen.queryByRole("heading", { name: /Needs doing/ })).not.toBeInTheDocument();
  });

  it("landAndWaterRowsShowNoCounts", async () => {
    const m: MonthData = {
      ...emptyMonth(),
      workouts: [{ id: "w1", clubId: "c", title: "Steady", workoutDate: "2026-12-04", startTime: "07:00" }],
      waterSessions: [{ id: "ws", clubId: "c", practiceId: null, eventId: null, title: "Row", startsAt: at(2026, 12, 4, 8), endsAt: at(2026, 12, 4, 10), meetAt: null, plan: null, createdBy: null }],
    };
    await open(m);
    const land = await screen.findByRole("button", { name: /Steady/ });
    const wet = screen.getByRole("button", { name: /Row/ });
    for (const row of [land, wet]) {
      expect(row.querySelector(".wa-counts")).toBeNull();
      expect(row).not.toHaveTextContent(/[✓✕?]/);
      expect(row.textContent?.replace(/\d{2}:\d{2}/, "")).not.toMatch(/\d/);
    }
  });

  it("anEventThatDoesNotAskShowsNoCountsAndOneThatDoesShowsThem", async () => {
    const ev = (id: string, name: string, asks: boolean) => ({ id, clubId: "c", kind: "race" as const, name, firstDay: "2026-12-04", lastDay: "2026-12-04", place: null, note: null, asksAvailability: asks, squadIds: [] });
    const m: MonthData = {
      ...emptyMonth(), events: [ev("e1", "Social", false), ev("e2", "Head", true)],
      eventAudiences: { e1: new Set(["a"]), e2: new Set(["a"]) },
      eventResponses: { e2: [{ eventId: "e2", userId: "a", canCome: true, reason: null }] },
    };
    await open(m);
    const social = await screen.findByRole("button", { name: /Social/ });
    const head = screen.getByRole("button", { name: /Head/ });
    expect(social.querySelector(".wa-counts")).toBeNull();
    expect(social).not.toHaveTextContent("✓");
    expect(social.querySelector(".wa-pills")).toBeNull();
    expect(within(head).getByText("✓1")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Month" }));
    fireEvent.click(screen.getByRole("button", { name: /16 Dec/ }));
    expect(screen.getAllByTitle("Social Head, 1 available, 0 can’t, 0 no answer")[0]).toHaveTextContent("✓1 ✕0 ?0");
  });

  it("nextWeekMovesTheAddressByASevenDays", async () => {
    await open(emptyMonth());
    fireEvent.click(screen.getByRole("button", { name: "Next week" }));
    expect(screen.getByTestId("where")).toHaveTextContent("/calendar/2026-12-07");
  });

  it("aPickedSquadSurvivesNextWeekAndDropsTheSessionPick", async () => {
    await open(emptyMonth(), "/calendar/2026-12-04?squad=s1&session=x");
    expect(await screen.findByRole("button", { name: "Squad: Seniors" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next week" }));
    expect(screen.getByTestId("where")).toHaveTextContent("/calendar/2026-12-07?squad=s1");
    expect(screen.getByTestId("where")).not.toHaveTextContent("session=");
  });

  it("theMonthArrowsKeepThePickedSquad", async () => {
    await open(emptyMonth(), "/calendar/2026-12-04?coach=me&squad=s1");
    fireEvent.click(screen.getByRole("button", { name: "Month" }));
    fireEvent.click(await screen.findByRole("button", { name: /Next month/ }));
    expect(screen.getByTestId("where")).toHaveTextContent(/\/calendar\/2027-01-01\?coach=me&squad=s1&view=month/);
  });

  it("pickingASessionOpensItsPanelWithWhosComingAndClosingPushesHistory", async () => {
    const p = practice(at(2026, 12, 4, 18, 0), { title: "Erg" });
    const m: MonthData = { ...emptyMonth(), practices: [p], practiceAudiences: { [p.id]: new Set(["a"]) } };
    loadMembers.mockResolvedValue([{ id: "a", displayName: "Ann", side: null, gender: "M", category: "senior" }]);
    await open(m, `/calendar/2026-12-04?session=${p.id}`);
    expect(await screen.findByRole("heading", { name: "Senior men" })).toBeInTheDocument();
    expect(screen.getByText("Ann")).toBeInTheDocument();
    // Under 1200 px it is the page: the week is behind the back link.
    expect(document.querySelectorAll(".wa-day")).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "‹ Week" }));
    await waitFor(() => expect(document.querySelectorAll(".wa-day")).toHaveLength(7));
    expect(screen.getByTestId("where")).not.toHaveTextContent("session=");
  });

  it("anOpenEditorTakesThePanelsPlace", async () => {
    const p = practice(at(2026, 12, 4, 18, 0), { title: "Erg" });
    loadMonth.mockResolvedValue({ ...emptyMonth(), practices: [p], practiceAudiences: { [p.id]: new Set(["a"]) } });
    loadNextWeek.mockResolvedValue({ practices: [], audiences: {}, responses: {} });
    render(
      <MemoryRouter initialEntries={[`/calendar/2026-12-04?session=${p.id}`]}>
        <Routes>
          <Route path="/calendar/:day" element={<WeekPage clubId="c-1" now={NOW} editor={<p>The editor</p>} />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByText("The editor")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Senior men" })).not.toBeInTheDocument();
  });

  it("aWideWindowShowsTheBoardAndOpensASessionBesideIt", async () => {
    withWidth(1400);
    const a = practice(at(2026, 12, 4, 18, 0), { title: "Evening", squadIds: ["s1"] });
    loadMembers.mockResolvedValue([{ id: "a", displayName: "Ann", side: null, gender: "M", category: "senior" }]);
    await open({ ...emptyMonth(), practices: [a], practiceAudiences: { [a.id]: new Set(["a"]) }, squadNames: { s1: "Seniors" } });
    expect(document.querySelectorAll(".wb-day")).toHaveLength(7);
    expect(document.querySelectorAll(".wa-day")).toHaveLength(0);
    const card = screen.getByRole("button", { name: /Evening/ });
    expect(card).toHaveTextContent("Seniors");
    expect(within(card).getByRole("img")).toHaveAccessibleName("0 can come, 0 can’t, 1 no answer. Fewer than half can come");
    fireEvent.click(card);
    expect(await screen.findByRole("heading", { name: "Evening", level: 2 })).toBeInTheDocument();
    // The seven columns stay, with the session marked (decision 136).
    expect(document.querySelectorAll(".wb-day")).toHaveLength(7);
    expect(screen.getByRole("button", { name: /Evening/ })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.getByRole("button", { name: /Evening/ })).toHaveAttribute("aria-pressed", "false"));
  });

  it("eachDaysPlusAddsToThatDay", async () => {
    withWidth(1400);
    await open(emptyMonth());
    fireEvent.click(screen.getByRole("button", { name: "Add to Wed 2 Dec" }));
    const menu = screen.getByRole("menu");
    const to = within(menu).getAllByRole("menuitem").map((x) => x.getAttribute("href") ?? "");
    expect(to.some((h) => h.includes("2026-12-02"))).toBe(true);
    expect(to.some((h) => h.includes("2026-12-04"))).toBe(false);
    const names = (group: string) => within(within(menu).getByRole("group", { name: group })).getAllByRole("menuitem").map((x) => x.querySelector(".cal-menu-title")?.textContent);
    expect(names("Session")).toEqual(["Outing", "Erg session", "Gym session"]);
    expect(names("Event")).toEqual(["Race", "Other event"]);
  });

  it("aPastSessionSaysWhetherItsRegisterWasTakenOnceThatIsKnown", async () => {
    withWidth(1400);
    const taken = practice(at(2026, 12, 2, 6, 30), { title: "Ergs" });
    const not = practice(at(2026, 12, 3, 6, 30), { title: "Weights" });
    loadMarksFor.mockResolvedValue([{ practiceId: taken.id }]);
    await open({ ...emptyMonth(), practices: [taken, not] });
    await waitFor(() => expect(screen.getByRole("button", { name: /Ergs/ })).toHaveTextContent("Register taken"));
    expect(screen.getByRole("button", { name: /Weights/ })).toHaveTextContent("Register not taken");
  });

  it("theLinesFollowTheWeekOnShow", async () => {
    await open(emptyMonth());
    await waitFor(() => expect(loadNeedsWeek).toHaveBeenLastCalledWith(expect.anything(), "c-1", NOW, null));
    fireEvent.click(screen.getByRole("button", { name: "Next week" }));
    await waitFor(() => expect(loadNeedsWeek).toHaveBeenLastCalledWith(expect.anything(), "c-1", NOW, at(2026, 12, 7)));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Next week");
    expect(await screen.findByRole("heading", { name: "Needs doing 0" })).toBeInTheDocument();
  });

  it("comingBackAfterTakingARegisterReadsTheLinesAgain", async () => {
    const p = practice(at(2026, 12, 3, 6, 30), { title: "Morning" });
    const week = (marks: { practiceId: string }[]) => weekData({ from: at(2026, 11, 30), practices: [p], marks: marks as never });
    loadNeedsWeek.mockResolvedValue(week([]));
    loadMonth.mockResolvedValue({ ...emptyMonth(), practices: [p] });
    render(
      <MemoryRouter initialEntries={["/"]}>
        <NeedsYouProvider clubId="c-1" now={NOW}>
          <Routes>
            <Route path="/" element={pageFor()} />
            <Route path="/session/:id" element={<Link to="/">Saved</Link>} />
          </Routes>
        </NeedsYouProvider>
      </MemoryRouter>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "Take register" }));
    loadNeedsWeek.mockResolvedValue(week([{ practiceId: p.id }]));
    loadMarksFor.mockResolvedValue([{ practiceId: p.id }]);
    fireEvent.click(screen.getByRole("link", { name: "Saved" }));
    await waitFor(() => expect(screen.getByRole("button", { name: /Morning/ })).toHaveTextContent("Register taken"));
    await waitFor(() => expect(screen.queryByRole("link", { name: "Take register" })).toBeNull());
  });

  it("aSundayClubsArrowsStayRightWhileAnotherMonthLoads", async () => {
    loadNeedsWeek.mockImplementation(async (_c: unknown, _id: unknown, _now: unknown, week: Date | null) => weekData({ from: week ?? at(2026, 11, 29), weekStartsOn: "sunday" }));
    await open({ ...emptyMonth(), weekStartsOn: "sunday" }, "/calendar/2026-11-29");
    loadMonth.mockReturnValue(new Promise(() => {}));
    fireEvent.click(screen.getByRole("button", { name: "Next week" }));
    expect(screen.getByTestId("where").textContent).toBe("/calendar/2026-12-06");
    expect(document.querySelector(".cal-head")).toHaveTextContent("6–12 Dec");
    fireEvent.click(screen.getByRole("button", { name: "Next week" }));
    expect(screen.getByTestId("where").textContent).toBe("/calendar/2026-12-13");
  });

  it("theLinesStillComeWhenAnotherMonthFails", async () => {
    await open(emptyMonth());
    loadMonth.mockRejectedValue(new Error("offline"));
    fireEvent.click(screen.getByRole("button", { name: "Month" }));
    fireEvent.click(screen.getByRole("button", { name: /Next month/ }));
    fireEvent.click(screen.getByRole("button", { name: "Week" }));
    expect(await screen.findByText(/Couldn’t load the week/)).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "Needs doing 0" })).toBeInTheDocument();
  });

  it("theKeyboardGoesToTheSessionAndBackToItsCard", async () => {
    withWidth(1400);
    const a = practice(at(2026, 12, 4, 18, 0), { title: "Evening" });
    await open({ ...emptyMonth(), practices: [a] });
    const card = screen.getByRole("button", { name: /Evening/ });
    card.focus();
    fireEvent.click(card);
    await waitFor(() => expect(screen.getByRole("heading", { name: "Evening", level: 2 })).toHaveFocus());
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.getByRole("button", { name: /Evening/ })).toHaveFocus());
  });

  it("aSessionClickedBesideAnEditorOpensInItsPlace", async () => {
    withWidth(1400);
    const a = practice(at(2026, 12, 4, 18, 0), { title: "Evening" });
    loadMonth.mockResolvedValue({ ...emptyMonth(), practices: [a] });
    render(
      <MemoryRouter initialEntries={["/calendar/practice/new?day=2026-12-04"]}>
        <Routes>
          <Route path="/calendar/practice/new" element={<WeekPage clubId="c-1" now={NOW} editor={<p>The editor</p>} />} />
          <Route path="/calendar/:day" element={pageFor()} />
        </Routes>
        <Where />
      </MemoryRouter>,
    );
    fireEvent.click(await screen.findByRole("button", { name: /Evening/ }));
    expect(screen.getByTestId("where").textContent).toBe(`/calendar/2026-12-04?session=${a.id}`);
    expect(await screen.findByRole("heading", { name: "Evening", level: 2 })).toBeInTheDocument();
    expect(screen.queryByText("The editor")).toBeNull();
  });

  it("picksASessionInTheMonthAndStaysThere", async () => {
    withWidth(1400);
    const a = practice(at(2026, 12, 4, 18, 0), { title: "Evening" });
    await open({ ...emptyMonth(), practices: [a] }, "/calendar/2026-12-04?view=month");
    fireEvent.click(await screen.findByRole("button", { name: /Evening/ }));
    expect(await screen.findByRole("heading", { name: "Evening", level: 2 })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Open week" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Edit" })).toHaveAttribute("href", `/calendar/practice/${a.id}?day=2026-12-04&view=month`);
  });

  it("cancelSessionIsInThePanelAndReadsTheWeekAgain", async () => {
    withWidth(1400);
    cancelPractice.mockReset().mockResolvedValue(undefined);
    const a = practice(at(2026, 12, 4, 18, 0), { title: "Evening" });
    await open({ ...emptyMonth(), practices: [a] }, `/calendar/2026-12-04?session=${a.id}`);
    const reads = loadMonth.mock.calls.length;
    fireEvent.click(await screen.findByRole("button", { name: "Cancel session" }));
    const dialog = await screen.findByRole("dialog", { name: "Cancel this session?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel session" }));
    await waitFor(() => expect(cancelPractice).toHaveBeenCalledWith(expect.anything(), a.id, false));
    await waitFor(() => expect(screen.queryByRole("heading", { name: "Evening", level: 2 })).toBeNull());
    expect(loadMonth.mock.calls.length).toBe(reads + 1);
  });

  describe("coach and squad filters", () => {
    const sessions = () => {
      const erg = practice(at(2026, 12, 4, 18, 0), { title: "Erg", squadIds: ["s1"] });
      const water = practice(at(2026, 12, 4, 19, 0), { title: "Water", squadIds: ["s2"] });
      const club = practice(at(2026, 12, 4, 20, 0), { title: "Club run", squadIds: [] });
      return { ...emptyMonth(), practices: [erg, water, club] };
    };
    const rowFor = (name: string) => screen.queryByRole("button", { name: new RegExp(name) });

    it("aSquadNarrowsToItsPracticesAndKeepsWholeClubOnes", async () => {
      await open(sessions(), "/calendar/2026-12-04?squad=s1");
      expect(await screen.findByRole("button", { name: /Erg/ })).toBeInTheDocument();
      expect(rowFor("Club run")).not.toBeNull();
      expect(rowFor("Water")).toBeNull();
    });

    it("aSquadHidesOtherSquadsErgSessionsAndRaces", async () => {
      team.loadSquads.mockResolvedValue([{ id: "s1", name: "Seniors", memberIds: ["r1"] }, { id: "s2", name: "Novices", memberIds: ["r2"] }]);
      const erg = (id: string, title: string, more: object) => ({ id, clubId: "c", title, workoutDate: "2026-12-04", startTime: "07:00", ...more });
      const race = (id: string, name: string, squadIds: string[]) => ({ id, clubId: "c", kind: "race" as const, name, firstDay: "2026-12-05", lastDay: "2026-12-05", place: null, note: null, asksAvailability: false, squadIds });
      await open({
        ...emptyMonth(), events: [race("e1", "Senior head", ["s1"]), race("e2", "Novice cup", ["s2"]), race("e3", "Club regatta", [])],
        workouts: [erg("w1", "Novice steady", { audience: "squads", squadIds: ["s2"] }), erg("w2", "Senior steady", { audience: "squads", squadIds: ["s1"] }),
          erg("w3", "Club steady", {}), erg("w4", "For one senior", { audience: "rowers", rowerIds: ["r1"] }), erg("w5", "For one novice", { audience: "rowers", rowerIds: ["r2"] })],
      }, "/calendar/2026-12-04?squad=s1");
      await waitFor(() => expect(rowFor("Novice steady")).toBeNull());
      for (const gone of ["Novice cup", "For one novice"]) expect(rowFor(gone)).toBeNull();
      for (const kept of ["Senior head", "Club regatta", "Senior steady", "Club steady", "For one senior"]) expect(rowFor(kept)).not.toBeNull();
    });

    it("coachMeUsesTheSquadsILookAfter", async () => {
      team.loadSquadCoaches.mockResolvedValue(new Map([["s2", ["u-me"]], ["s1", ["u-sam"]]]));
      await open(sessions(), "/calendar/2026-12-04?coach=me");
      await waitFor(() => expect(rowFor("Erg")).toBeNull());
      expect(rowFor("Water")).not.toBeNull();
      expect(rowFor("Club run")).not.toBeNull();
    });

    it("coachMeWithNoSquadCoachesShowsEverythingAndThePrompt", async () => {
      await open(sessions(), "/calendar/2026-12-04?coach=me");
      expect(await screen.findByRole("link", { name: "Club → Squads" })).toHaveAttribute("href", "/club#squads");
      expect(rowFor("Erg")).not.toBeNull();
      expect(rowFor("Water")).not.toBeNull();
    });

    it("changingTheSquadPushesAndKeepsTheOtherParams", async () => {
      withWidth(1400);
      const m = sessions();
      await open(m, `/calendar/2026-12-04?session=${m.practices[0].id}&x=1`);
      fireEvent.click(screen.getByRole("button", { name: /^Squad: / }));
      fireEvent.click(await screen.findByRole("menuitemradio", { name: "Novices" }));
      expect(screen.getByTestId("where")).toHaveTextContent(`session=${m.practices[0].id}&x=1&squad=s2`);
      await waitFor(() => expect(rowFor("Erg")).toBeNull());
    });
  });
});

describe("dense layout", () => {
  it("pageHasOnePrimaryAction", async () => {
    await open(emptyMonth());
    const primaries = document.querySelectorAll(".cal-head .d-primary");
    expect(primaries).toHaveLength(1);
    expect(primaries[0]).toHaveTextContent("Add");
    for (const name of ["Share week", "Who’s available"]) {
      expect(screen.getByRole("link", { name })).not.toHaveClass("d-primary");
    }
  });

  it("viewTabsFiltersAndPagingShareOneToolbarRow", async () => {
    await open(emptyMonth());
    const bars = document.querySelectorAll(".cal-toolbar");
    expect(bars).toHaveLength(1);
    const bar = bars[0] as HTMLElement;
    expect(within(bar).getByRole("button", { name: "Week" })).toBeInTheDocument();
    expect(await within(bar).findByRole("button", { name: "Squad: All" })).toBeInTheDocument();
    expect(within(bar).getByRole("button", { name: "Coach: All" })).toBeInTheDocument();
    // Paging sits at the right end of the row: ‹ Today ›.
    const paging = bar.lastElementChild as HTMLElement;
    expect(paging).toHaveClass("cal-week-nav");
    expect(within(paging).getByRole("button", { name: "Previous week" })).toHaveTextContent("‹");
    expect(within(paging).getByRole("button", { name: "Today" })).toBeInTheDocument();
    expect(within(paging).getByRole("button", { name: "Next week" })).toHaveTextContent("›");
    // No second toolbar: the filter bar sits inside this one.
    expect(document.querySelectorAll(".cf-bar")).toHaveLength(1);
    expect(bar.querySelector(".cf-bar")).not.toBeNull();
  });

  it("theFilterPromptSitsUnderTheToolbarNotInIt", async () => {
    // No squad has a coach yet and Coach is Me: the prompt shows, on its own line below the one-line toolbar.
    await open(emptyMonth(), "/calendar/2026-12-04?coach=me");
    const prompt = (await screen.findByRole("link", { name: "Club → Squads" })).closest(".cf-prompt") as HTMLElement;
    const bar = document.querySelector(".cal-toolbar") as HTMLElement;
    expect(bar.contains(prompt)).toBe(false);
    expect(bar.compareDocumentPosition(prompt) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(bar.lastElementChild).toHaveClass("cal-week-nav");
    expect(within(bar).getByRole("button", { name: /^Coach: / })).toBeInTheDocument();
  });

  it("aFiltersLoadErrorSitsUnderTheToolbarNotInIt", async () => {
    team.loadSquads.mockRejectedValue(new Error("offline"));
    await open(emptyMonth());
    const error = (await screen.findByText(/Couldn’t load coaches and squads/)).closest(".cal-error-row") as HTMLElement;
    const bar = document.querySelector(".cal-toolbar") as HTMLElement;
    expect(bar.contains(error)).toBe(false);
    expect(bar.compareDocumentPosition(error) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(bar.lastElementChild).toHaveClass("cal-week-nav");
  });

  it("theHeadingNamesTheWeekAndTheBreadcrumbItsDates", async () => {
    await open(emptyMonth());
    const head = document.querySelector(".cal-head") as HTMLElement;
    expect(within(head).getByRole("heading", { name: "This week" })).toBeInTheDocument();
    expect(head.querySelector(".d-crumb")).toHaveTextContent(/30 Nov.*6 Dec/);
    fireEvent.click(screen.getByRole("button", { name: "Next week" }));
    expect(await screen.findByRole("heading", { name: "Next week" })).toBeInTheDocument();
    fireEvent.click(await screen.findByRole("button", { name: "Month" }));
    expect(screen.getByRole("heading", { name: "December 2026", level: 1 })).toBeInTheDocument();
  });

  it("theMonthKeepsTheTabsAndFiltersInTheOneToolbar", async () => {
    await open(emptyMonth());
    fireEvent.click(screen.getByRole("button", { name: "Month" }));
    const bar = document.querySelector(".cal-toolbar") as HTMLElement;
    expect(within(bar).getByRole("button", { name: "Month" })).toHaveAttribute("aria-pressed", "true");
    expect(within(bar).getByRole("button", { name: /^Squad: / })).toBeInTheDocument();
    expect(bar.querySelector(".cal-week-nav")).toBeNull();
  });
});

describe("Calendar controls and load errors", () => {
  const everyControlIsNamed = () => {
    const controls = [...screen.getAllByRole("button"), ...screen.getAllByRole("link")];
    expect(controls.length).toBeGreaterThan(3);
    for (const control of controls) expect(control).toHaveAccessibleName();
    // An icon-only control also says what it is as a tooltip.
    for (const control of controls.filter((c) => !c.textContent?.trim() && c.querySelector("svg"))) {
      expect(control).toHaveAttribute("title", control.getAttribute("aria-label") ?? "");
    }
  };

  it("everyButtonAndLinkOnTheCalendarHasAnAccessibleName", async () => {
    await open(emptyMonth());
    await waitFor(() => expect(loadMonth).toHaveBeenCalled());
    everyControlIsNamed();
    fireEvent.click(screen.getByRole("button", { name: "Month" }));
    everyControlIsNamed();
  });

  it("aFailedLoadSaysWhatFailedAndTryAgainLoadsAgain", async () => {
    loadMonth.mockRejectedValueOnce(new Error("offline"));
    loadNextWeek.mockResolvedValue({ practices: [], audiences: {}, responses: {} });
    loadMonth.mockResolvedValue(emptyMonth());
    render(
      <MemoryRouter initialEntries={["/calendar/2026-12-04"]}><Routes><Route path="/calendar/:day" element={pageFor()} /></Routes></MemoryRouter>,
    );
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t load the week. offline");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(loadMonth).toHaveBeenCalledTimes(2);
  });
});

describe("planning a week (decision 133)", () => {
  const outing = (o = {}) => practice(at(2026, 12, 5, 6, 30), { id: "p-1", title: "Water", ...o });
  const withOuting = (o = {}): MonthData => ({
    ...emptyMonth(), practices: [outing(o)], practiceAudiences: { "p-1": new Set(["u1", "u2"]) },
    responses: { "p-1": [{ practiceId: "p-1", userId: "u1", answer: "going", reason: null, checkedInAt: null }] },
  });
  beforeEach(() => {
    withWidth(1400);
    plan.planningReady.mockResolvedValue(true);
    plan.copySessions.mockResolvedValue(1);
    plan.moveSession.mockResolvedValue(undefined);
    plan.loadCopyWeeks.mockResolvedValue({
      before: { ...emptyMonth(), practices: [practice(at(2026, 11, 28, 6, 30), { id: "a", title: "Long outing" }), practice(at(2026, 11, 23, 6, 30), { id: "b", title: "Too late" })] },
      target: emptyMonth(),
    });
  });

  it("copiesLastWeekFromAnEmptyWeekAndReadsItAgain", async () => {
    await open(emptyMonth());
    fireEvent.click(await screen.findByRole("button", { name: "Copy last week" }));
    const dialog = await screen.findByRole("dialog", { name: "Copy last week" });
    expect(await within(dialog).findByRole("checkbox", { name: /Long outing/ })).toBeChecked();
    expect(within(dialog).getByRole("checkbox", { name: /Too late.*That time has passed/ })).toBeDisabled();
    const reads = loadMonth.mock.calls.length;
    fireEvent.click(within(dialog).getByRole("button", { name: "Copy 1 session" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(plan.copySessions.mock.calls[0][1].map((r: { id: string }) => r.id)).toEqual(["a"]);
    await waitFor(() => expect(loadMonth.mock.calls.length).toBe(reads + 1));
  });

  it("nothingTickedCopiesNothing", async () => {
    await open(emptyMonth());
    fireEvent.click(await screen.findByRole("button", { name: "Copy last week" }));
    fireEvent.click(await screen.findByRole("checkbox", { name: /Long outing/ }));
    expect(within(screen.getByRole("dialog")).getByRole("button", { name: "Copy" })).toBeDisabled();
  });

  it("aLostReplyReadsTheListAgain", async () => {
    plan.copySessions.mockRejectedValue(new Error("TypeError: Failed to fetch"));
    await open(emptyMonth());
    fireEvent.click(await screen.findByRole("button", { name: "Copy last week" }));
    fireEvent.click(await screen.findByRole("button", { name: "Copy 1 session" }));
    expect(await screen.findByText(/check the list before copying again/)).toBeInTheDocument();
    await waitFor(() => expect(plan.loadCopyWeeks).toHaveBeenCalledTimes(2));
  });

  it("isInTheAddMenuAndHiddenBeforeTheDatabaseHasIt", async () => {
    await open(withOuting());
    await screen.findByRole("button", { name: /Water/ });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(await screen.findByRole("menuitem", { name: /Copy last week/ })).toBeInTheDocument();
    cleanup();
    plan.planningReady.mockResolvedValue(false);
    await open(emptyMonth());
    expect(screen.queryByRole("button", { name: "Copy last week" })).toBeNull();
  });

  it("isNotOfferedForAWeekThatIsOver", async () => {
    await open(emptyMonth(), "/calendar/2026-11-25");
    expect(screen.queryByRole("button", { name: "Copy last week" })).toBeNull();
  });

  const card = () => document.querySelector<HTMLElement>("[data-session='p-1']")!;
  const dropOn = (day: string) => {
    document.elementFromPoint = () => document.querySelector(`[data-drop-day='${day}']`);
  };
  const pointer = (el: Element | Window, type: string, x: number, y: number, pointerType = "mouse") =>
    fireEvent(el, Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: x, clientY: y }), { pointerId: 1, pointerType, isPrimary: true }));

  it("draggingACardAsksFirstThenMovesIt", async () => {
    await open(withOuting());
    await waitFor(() => expect(card()).toHaveClass("wk-movable"));
    dropOn("2026-12-06");
    pointer(card(), "pointerdown", 10, 10);
    pointer(window, "pointermove", 60, 10);
    expect(document.querySelector("[data-drop-day='2026-12-06']")).toHaveClass("wk-drop");
    pointer(window, "pointerup", 60, 10);
    const dialog = await screen.findByRole("dialog", { name: "Move to Sun 6 Dec?" });
    expect(dialog).toHaveTextContent("1 rower has answered. They’ll be asked again.");
    expect(plan.moveSession).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Move" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(plan.moveSession.mock.calls[0].slice(1)).toEqual([expect.objectContaining({ id: "p-1" }), at(2026, 12, 6), false]);
  });

  it("aDayThatHasPassedTakesNoDropAndEscapeLetsGo", async () => {
    await open(withOuting());
    await waitFor(() => expect(card()).toHaveClass("wk-movable"));
    dropOn("2026-12-02");
    pointer(card(), "pointerdown", 10, 10);
    pointer(window, "pointermove", 60, 10);
    expect(document.querySelector(".wk-drop")).toBeNull();
    pointer(window, "pointerup", 60, 10);
    expect(screen.queryByRole("dialog")).toBeNull();
    dropOn("2026-12-06");
    pointer(card(), "pointerdown", 10, 10);
    pointer(window, "pointermove", 60, 10);
    fireEvent.keyDown(window, { key: "Escape" });
    pointer(window, "pointerup", 60, 10);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("lettingGoAfterEscapeIsNotAClick", async () => {
    await open(withOuting());
    await waitFor(() => expect(card()).toHaveClass("wk-movable"));
    dropOn("2026-12-06");
    pointer(card(), "pointerdown", 10, 10);
    pointer(window, "pointermove", 60, 10);
    fireEvent.keyDown(window, { key: "Escape" });
    pointer(card(), "pointerup", 12, 10);
    fireEvent.click(card().querySelector("button") ?? card());
    expect(screen.getByTestId("where")).not.toHaveTextContent("session=");
  });

  it("stillDragsAfterASessionWasTheWholePage", async () => {
    withWidth(1024);
    await open(withOuting(), "/calendar/2026-12-05?session=p-1");
    fireEvent.click(await screen.findByRole("button", { name: /Week$/ }));
    await waitFor(() => expect(card()).toHaveClass("wk-movable"));
    dropOn("2026-12-06");
    pointer(card(), "pointerdown", 10, 10);
    pointer(window, "pointermove", 60, 10);
    pointer(window, "pointerup", 60, 10);
    expect(await screen.findByRole("dialog", { name: "Move to Sun 6 Dec?" })).toBeInTheDocument();
  });

  it("aFingerScrollsUnlessItHoldsFirst", async () => {
    await open(withOuting());
    await waitFor(() => expect(card()).toHaveClass("wk-movable"));
    dropOn("2026-12-06");
    vi.useFakeTimers();
    try {
      pointer(card(), "pointerdown", 10, 10, "touch");
      pointer(window, "pointermove", 10, 60, "touch");
      expect(document.querySelector(".wk-ghost")).toBeNull();
      pointer(window, "pointerup", 10, 60, "touch");
      pointer(card(), "pointerdown", 10, 10, "touch");
      act(() => void vi.advanceTimersByTime(450));
      expect(document.querySelector(".wk-ghost")).not.toBeNull();
      pointer(window, "pointerup", 10, 10, "touch");
      act(() => void vi.advanceTimersByTime(400));
    } finally {
      vi.useRealTimers();
    }
    expect(screen.getByRole("dialog", { name: "Move to Sun 6 Dec?" })).toBeInTheDocument();
  });

  it("moveToOnASeriesAsksWhetherTheRestMoveAndKeepsAnErrorInSight", async () => {
    lastInSeries.mockResolvedValue(outing({ startsAt: at(2026, 12, 19, 6, 30) }));
    plan.moveSession.mockRejectedValueOnce(new Error("It has started or has a register, so it can't move."));
    await open(withOuting({ seriesId: "s" }), "/calendar/2026-12-05?session=p-1");
    fireEvent.click(await screen.findByRole("button", { name: "Move to…" }));
    const dialog = screen.getByRole("dialog", { name: "Move Water" });
    fireEvent.change(within(dialog).getByLabelText("New day"), { target: { value: "2026-12-08" } });
    expect(await within(dialog).findByText(/^3 sessions move by as many days/)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "This and the rest" }));
    expect(await within(dialog).findByText(/It has started or has a register/)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "This one only" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(plan.moveSession.mock.calls.map((c) => c[3])).toEqual([true, false]);
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/calendar/2026-12-08?session=p-1"));
  });

  it("aSessionThatHasStartedDoesNotMove", async () => {
    await open(withOuting({ startsAt: at(2026, 12, 3, 6, 30) }), "/calendar/2026-12-03?session=p-1");
    await screen.findByRole("link", { name: "Open" });
    expect(screen.queryByRole("button", { name: "Move to…" })).toBeNull();
  });
});
