import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { boat } from "../boats/boatFixtures";
import type { MonthData } from "../calendar/calendarTypes";
import type { NeedLine } from "../needs/needsYouRules";
import type { AttendanceMark, Practice, PracticeResponse, WaterSession } from "../rules/calendarTypes";
import { ClubOverviewPage } from "./ClubOverviewPage";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({}) }));

const svc = vi.hoisted(() => ({
  loadMonth: vi.fn(), loadMarksFor: vi.fn(), loadMembers: vi.fn(), boatsOfSessions: vi.fn(),
  clubWorkouts: vi.fn(), workoutAudiences: vi.fn(), linkedSessions: vi.fn(),
  loadMyClubRole: vi.fn(), loadClubMembers: vi.fn(), loadSquads: vi.fn(), loadSquadCoaches: vi.fn(), loadFollowUps: vi.fn(),
}));
vi.mock("../calendar/calendarService", () => ({ loadMonth: svc.loadMonth, loadMarksFor: svc.loadMarksFor, loadMembers: svc.loadMembers }));
vi.mock("../boats/boatService", () => ({ boatsOfSessions: svc.boatsOfSessions }));
vi.mock("../workouts/workoutService", () => ({ clubWorkouts: svc.clubWorkouts, workoutAudiences: svc.workoutAudiences, linkedSessions: svc.linkedSessions }));
vi.mock("../club/clubService", () => ({ loadMyClubRole: svc.loadMyClubRole, loadClubMembers: svc.loadClubMembers, loadSquads: svc.loadSquads }));
vi.mock("../club/coachingTeamService", () => ({ loadSquadCoaches: svc.loadSquadCoaches, loadFollowUps: svc.loadFollowUps }));

const needsValue = vi.hoisted(() => ({ current: {} as Record<string, unknown> }));
vi.mock("../needs/NeedsYouContext", () => ({ useNeedsYou: () => needsValue.current }));

const NOW = new Date(2026, 11, 14, 9); // Monday 14 Dec 2026
const at = (day: number, hour = 7) => new Date(2026, 11, day, hour);

const practice = (id: string, startsAt: Date, o: Partial<Practice> = {}): Practice => ({
  id, clubId: "c", seriesId: null, startsAt, endsAt: new Date(startsAt.getTime() + 3_600_000), title: id, place: null, remind: false,
  cancelled: false, createdBy: null, squadIds: [], kind: "practice", plan: [], rounds: 1, ...o,
});
const water = (id: string, practiceId: string): WaterSession => ({
  id, clubId: "c", practiceId, eventId: null, title: id, startsAt: at(15), endsAt: at(15, 9), meetAt: null, plan: null, createdBy: null,
});
const answer = (practiceId: string, userId: string, a: "going" | "cant" | null): PracticeResponse => ({ practiceId, userId, answer: a, reason: null, checkedInAt: null });
const mark = (practiceId: string, userId: string): AttendanceMark => ({ practiceId, userId, mark: "present", setBy: null, setAt: at(8) });
const line = (key: string, rowerId?: string): NeedLine => ({ kind: rowerId ? "notAnswered" : "notCrewed", rowerId, text: "x", fix: "remind", key, name: key, group: null, facts: [] });

const MEMBERS = ["r1", "r2", "r3", "r4", "r5"].map((id) => ({ id, displayName: `Rower ${id}`, side: null, gender: "M", category: "senior" }));
const SQUADS = [{ id: "sa", name: "Senior men", memberIds: ["r1", "r2", "r3"] }, { id: "sb", name: "Novices", memberIds: ["r4"] }];

function month(): MonthData {
  return {
    weekStartsOn: "monday", from: new Date(2026, 10, 30), to: new Date(2027, 0, 4), events: [], eventAudiences: {}, eventResponses: {}, terms: [], workouts: [], waterBoats: {}, squadNames: {},
    practices: [practice("p1", at(15), { squadIds: ["sa"] }), practice("p2", at(16)), practice("q1", at(9)), practice("q2", at(10))],
    practiceAudiences: { p1: new Set(["r1", "r2", "r3"]), p2: new Set(["r1", "r4", "r5"]) },
    responses: { p1: [answer("p1", "r1", "going"), answer("p1", "r2", null)], p2: [answer("p2", "r4", "going")] },
    waterSessions: [water("w1", "p1")],
  };
}

function setNeeds(lines: NeedLine[] | null, error: string | null = null) {
  needsValue.current = { open: lines, data: lines ? {} : null, error, refresh: vi.fn(), today: NOW };
}

function Where() {
  const l = useLocation();
  return <p data-testid="where">{l.pathname + l.search}</p>;
}

function open(path = "/club-overview") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/club-overview" element={<ClubOverviewPage clubId="c-1" now={NOW} />} />
        <Route path="*" element={<Where />} />
      </Routes>
      <Where />
    </MemoryRouter>,
  );
}

const card = (name: string) => within(screen.getByRole("region", { name }));

beforeEach(() => {
  for (const fn of Object.values(svc)) fn.mockReset();
  svc.loadMonth.mockResolvedValue(month());
  svc.loadMarksFor.mockResolvedValue([mark("q1", "r1")]);
  svc.loadMembers.mockResolvedValue(MEMBERS);
  svc.boatsOfSessions.mockResolvedValue([boat("b1", "w1", ["r1", "r2"], { boatType: "4-" })]);
  svc.clubWorkouts.mockResolvedValue([]);
  svc.workoutAudiences.mockResolvedValue(new Map());
  svc.linkedSessions.mockResolvedValue([]);
  svc.loadMyClubRole.mockResolvedValue({ id: "me", role: "owner" });
  svc.loadClubMembers.mockResolvedValue([
    { id: "me", displayName: "Cara Coach", isCoach: true }, ...MEMBERS.map((m) => ({ id: m.id, displayName: m.displayName, isCoach: false })),
  ]);
  svc.loadSquads.mockResolvedValue(SQUADS);
  svc.loadSquadCoaches.mockResolvedValue(new Map());
  svc.loadFollowUps.mockResolvedValue(new Map());
  setNeeds([line("k1", "r1"), line("k2", "r4"), line("k3")]);
  localStorage.clear();
});
afterEach(cleanup);

describe("Club overview page", () => {
  test("pageHasOnePrimaryAction", async () => {
    const { container } = open();
    await card("Sessions planned and crewed").findByRole("link", { name: "2 sessions" });
    expect(container.querySelectorAll(".ny-head .d-primary").length).toBeLessThanOrEqual(1);
  });

  test("showsFourCardsEachWithItsPeriodAndLinkedNumbers", async () => {
    open();
    const planned = card("Sessions planned and crewed");
    expect(await planned.findByRole("link", { name: "2 sessions" })).toHaveAttribute("href", "/calendar");
    expect(planned.getByText(/Next 7 days/)).toBeInTheDocument();
    expect(planned.getByRole("link", { name: "1 with boats" })).toBeInTheDocument();
    expect(planned.getByRole("link", { name: "2 empty seats" })).toBeInTheDocument(); // a four with two seated

    const coming = card("Who’s coming");
    expect(await coming.findByRole("link", { name: "Senior men: 33% · 1 of 3 answered" })).toHaveAttribute("href", "/calendar/available");
    expect(coming.getByRole("link", { name: "Whole club: 33% · 1 of 3 answered" })).toBeInTheDocument();

    const records = card("Records up to date");
    expect(await records.findByRole("link", { name: "Registers taken: 50% · 1 of 2" })).toHaveAttribute("href", "/calendar/attendance");
    expect(records.getByText(/Last 7 days/)).toBeInTheDocument();
    expect(records.getByRole("link", { name: "Erg sessions complete: No sessions yet" })).toHaveAttribute("href", "/workouts");
    expect(records.getByText("No sessions yet")).toBeInTheDocument();

    const attention = card("Who needs attention");
    expect(await attention.findByRole("link", { name: "Senior men: 1 line" })).toHaveAttribute("href", "/?squad=sa");
    expect(attention.getByRole("link", { name: "2 rowers flagged" })).toBeInTheDocument();
    expect(attention.getByRole("link", { name: "3 unassigned" })).toBeInTheDocument();
  });

  test("eachAttentionRowOpensNeedsYouOnItsOwnSquadOrCoach", async () => {
    svc.loadClubMembers.mockResolvedValue([{ id: "c9", displayName: "Cara Coach", isCoach: true }, ...MEMBERS.map((m) => ({ id: m.id, displayName: m.displayName, isCoach: false }))]);
    svc.loadFollowUps.mockResolvedValue(new Map([["k1", { coachId: "c9" }]]));
    setNeeds([line("k1", "r1"), line("k2", "r5"), line("k3")]);
    open();
    const attention = card("Who needs attention");
    expect(await attention.findByRole("link", { name: "Senior men: 1 line" })).toHaveAttribute("href", "/?squad=sa");
    expect(attention.getByRole("link", { name: "Cara Coach: 1 assigned" })).toHaveAttribute("href", "/?coach=c9");
    expect(attention.getByRole("link", { name: "No squad: 1 line" })).toHaveAttribute("href", "/");
    expect(attention.getByRole("link", { name: "Boats: 1 line" })).toHaveAttribute("href", "/");
  });

  test("theCalendarLinkCarriesTheFilterAndWhosAvailableStaysPlain", async () => {
    open("/club-overview?squad=sa");
    expect(await card("Sessions planned and crewed").findByRole("link", { name: "2 sessions" })).toHaveAttribute("href", "/calendar?squad=sa");
    expect(await card("Who’s coming").findByRole("link", { name: "Senior men: 33% · 1 of 3 answered" })).toHaveAttribute("href", "/calendar/available");
  });

  test("workoutsWithNoCheckInsSayNoCheckInsYetNotNoSessions", async () => {
    svc.clubWorkouts.mockResolvedValue([{ id: "w9", workoutDate: "2026-12-10", title: "t", pieces: [] }]);
    svc.workoutAudiences.mockResolvedValue(new Map([["w9", new Set(["r1"])]]));
    open();
    const records = card("Records up to date");
    expect(await records.findByRole("link", { name: "Erg sessions complete: No check-ins yet" })).toHaveTextContent("No check-ins yet");
  });

  test("aClubWithNothingShowsZerosAndNoSessionsYet", async () => {
    svc.loadMonth.mockResolvedValue({ ...month(), practices: [], waterSessions: [], practiceAudiences: {}, responses: {} });
    svc.loadMarksFor.mockResolvedValue([]);
    setNeeds([]);
    open();
    expect(await card("Sessions planned and crewed").findByRole("link", { name: "0 sessions" })).toBeInTheDocument();
    expect(card("Who’s coming").getByText("No sessions yet")).toBeInTheDocument();
    expect(card("Records up to date").getAllByText("No sessions yet")).toHaveLength(2);
    expect(card("Who needs attention").getByText("Nothing needs attention.")).toBeInTheDocument();
  });

  test("remindAppearsOnASquadWithUnansweredRowersAndNamesThem", async () => {
    open();
    const link = await card("Who’s coming").findByRole("link", { name: "Remind Senior men" });
    const href = link.getAttribute("href") ?? "";
    expect(href.startsWith("https://wa.me/?text=")).toBe(true);
    const text = decodeURIComponent(href.split("text=")[1]);
    expect(text).toContain("Rower"); // first names of r2 and r3, the unanswered
    expect(text).toContain("rowingpals.com/go");
  });

  test("oneFailedSourceShowsItsOwnErrorAndTheOtherCardsStayAndTryAgainWorks", async () => {
    svc.loadMarksFor.mockRejectedValueOnce(new Error("marks down"));
    open();
    const records = card("Records up to date");
    expect(await records.findByRole("alert")).toHaveTextContent("marks down");
    expect(await card("Sessions planned and crewed").findByRole("link", { name: "2 sessions" })).toBeInTheDocument();
    expect(card("Who needs attention").getByRole("link", { name: "2 rowers flagged" })).toBeInTheDocument();
    fireEvent.click(records.getByRole("button", { name: "Try again" }));
    expect(await records.findByRole("link", { name: "Registers taken: 50% · 1 of 2" })).toBeInTheDocument();
  });

  test("aCoachWhoIsNotAnOwnerStartsOnMeOnceTheClubHasSquadCoachesAndAnOwnerStartsOnAll", async () => {
    svc.loadMyClubRole.mockResolvedValue({ id: "me", role: "member" });
    svc.loadSquadCoaches.mockResolvedValue(new Map([["sb", ["me"]]]));
    open();
    await screen.findByRole("button", { name: "Coach: Me" });
    // Me looks after the novices only: one practice-less squad, one flagged rower.
    expect(await card("Who needs attention").findByRole("link", { name: "1 rower flagged" })).toBeInTheDocument();
    expect(card("Who needs attention").queryByRole("link", { name: "2 rowers flagged" })).not.toBeInTheDocument();
    cleanup();

    svc.loadMyClubRole.mockResolvedValue({ id: "me", role: "owner" });
    open();
    await card("Who needs attention").findByRole("link", { name: "2 rowers flagged" });
    expect(screen.getByRole("button", { name: "Coach: All" })).toBeInTheDocument();
  });

  test("anAddressCoachWinsOverTheMeStartAndChoosingAllStaysAll", async () => {
    svc.loadMyClubRole.mockResolvedValue({ id: "me", role: "member" });
    svc.loadSquadCoaches.mockResolvedValue(new Map([["sb", ["me"]]]));
    open("/club-overview?coach=all");
    await card("Who needs attention").findByRole("link", { name: "2 rowers flagged" });
    expect(screen.getByRole("button", { name: "Coach: All" })).toBeInTheDocument();
    cleanup();

    open();
    await screen.findByRole("button", { name: "Coach: Me" });
    fireEvent.click(screen.getByRole("button", { name: "Coach: Me" }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: "All" }));
    await card("Who needs attention").findByRole("link", { name: "2 rowers flagged" });
    expect(screen.getByRole("button", { name: "Coach: All" })).toBeInTheDocument();
  });

  test("theSquadFilterNarrowsEveryCardAndTheNeedsYouLinksCarryIt", async () => {
    open("/club-overview?squad=sa");
    await card("Who needs attention").findByRole("link", { name: "1 rower flagged" });
    expect(card("Sessions planned and crewed").getByRole("link", { name: "2 sessions" })).toBeInTheDocument(); // p1 for the squad, p2 whole club
    expect(card("Who’s coming").queryByText(/Novices/)).not.toBeInTheDocument();
    expect(card("Who needs attention").getByRole("link", { name: "Senior men: 1 line" })).toHaveAttribute("href", "/?squad=sa");
  });

  test("aClubWithNoSquadCoachesPicksMeAndShowsEverythingWithAPrompt", async () => {
    open("/club-overview?coach=me");
    expect(await screen.findByText(/Pick the squads you coach in/)).toBeInTheDocument();
    await card("Who needs attention").findByRole("link", { name: "2 rowers flagged" });
  });

  test("needsYouFailingShowsOnlyTheAttentionCardsError", async () => {
    setNeeds(null, "needs down");
    open();
    expect(await card("Who needs attention").findByRole("alert")).toHaveTextContent("needs down");
    expect(await card("Sessions planned and crewed").findByRole("link", { name: "2 sessions" })).toBeInTheDocument();
  });
});

describe("Club overview page, team failures and ex-coaches", () => {
  test("aSquadsFailureShowsTheAlertAndTryAgainReloadsTheTeam", async () => {
    svc.loadSquads.mockRejectedValueOnce(new Error("squads down"));
    open();
    const alert = await screen.findByText(/Couldn’t load coaches and squads\. squads down/);
    expect(alert).toHaveAttribute("role", "alert");
    const calls = svc.loadSquads.mock.calls.length;
    fireEvent.click(within(alert.closest(".cal-error-row") as HTMLElement).getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(svc.loadSquads.mock.calls.length).toBeGreaterThan(calls));
    await waitFor(() => expect(screen.queryByText(/Couldn’t load coaches and squads/)).not.toBeInTheDocument());
  });

  test("aMissingFollowUpsTableIsNotAnError", async () => {
    svc.loadFollowUps.mockResolvedValue(new Map());
    open();
    await card("Who needs attention").findByRole("link", { name: "2 rowers flagged" });
    expect(screen.queryByText(/Couldn’t load coaches and squads/)).not.toBeInTheDocument();
  });

  test("aRowOfSomeoneWhoIsNoLongerACoachLinksToThePlainPage", async () => {
    svc.loadFollowUps.mockResolvedValue(new Map([["k1", { coachId: "r5" }]]));
    open();
    expect(await card("Who needs attention").findByRole("link", { name: "Rower r5 (no longer a coach): 1 assigned" })).toHaveAttribute("href", "/");
  });
});
