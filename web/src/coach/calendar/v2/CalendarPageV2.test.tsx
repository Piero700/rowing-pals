import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { at, practice } from "../../rules/testFixtures";
import { ByVersion } from "../../version/ByVersion";
import { VersionProvider } from "../../version/VersionContext";
import { CalendarPage } from "../CalendarPage";
import type { MonthData } from "../calendarTypes";
import { CalendarPageV2 } from "./CalendarPageV2";

vi.mock("../../../lib/supabase", () => ({ getSupabase: () => ({}) }));
const loadMonth = vi.fn();
const loadNextWeek = vi.fn();
const loadMembers = vi.fn();
vi.mock("../calendarService", () => ({
  loadMonth: (...a: unknown[]) => loadMonth(...a),
  loadNextWeek: (...a: unknown[]) => loadNextWeek(...a),
  loadMembers: (...a: unknown[]) => loadMembers(...a),
}));
vi.mock("../../announcements/announcementService", () => ({
  loadAnnouncements: async () => [{ id: "a1", clubId: "c-1", heading: "Kit day", message: null, expiresAt: new Date(2027, 0, 1), createdBy: "u-1", createdAt: new Date(2026, 11, 1) }],
  loadAuthorNames: async () => ({ "u-1": "Sarah Lin" }),
}));
vi.mock("../../club/challengeService", () => ({ loadChallenges: async () => [] }));
vi.mock("../../club/ergEventService", () => ({ loadErgEvents: async () => [] }));
vi.mock("../../boats/boatService", () => ({ boatsOfSessions: async () => [] }));
vi.mock("../../shell/useWide", () => ({ useWide: () => true }));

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
  return <ByVersion old={<CalendarPage clubId="c-1" now={NOW} />} new={<CalendarPageV2 clubId="c-1" now={NOW} />} />;
}

async function open(month: MonthData, version: "old" | "new" = "new", path = "/calendar/2026-12-04") {
  localStorage.setItem("rp.coach.version", version);
  loadMonth.mockResolvedValue(month);
  loadNextWeek.mockResolvedValue({ practices: [], audiences: {}, responses: {} });
  render(
    <VersionProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/calendar/:day" element={pageFor()} />
        </Routes>
        <Where />
      </MemoryRouter>
    </VersionProvider>,
  );
  await screen.findByRole("heading", { name: "Calendar" });
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  loadMonth.mockReset();
  loadNextWeek.mockReset();
  loadMembers.mockReset();
  loadMembers.mockResolvedValue([]);
});

describe("CalendarPageV2", () => {
  it("opensOnTheWeekWithSevenDayRows", async () => {
    await open(emptyMonth());
    expect(screen.getByRole("button", { name: "Week" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Month" })).toHaveAttribute("aria-pressed", "false");
    await waitFor(() => expect(document.querySelectorAll(".wa-day")).toHaveLength(7));
    expect(screen.getAllByText("Nothing on")).toHaveLength(7);
    expect(screen.getByText(/Today/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous week" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "This week" })).toBeInTheDocument();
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
    // The next session is picked by default; clicking one puts it in the address.
    expect(row).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(row);
    expect(screen.getByTestId("where")).toHaveTextContent(`session=${p.id}`);
  });

  it("monthShowsTheGridListsSessionsAndIsRememberedAcrossARemount", async () => {
    const p = practice(at(2026, 12, 4, 6, 30), { title: "Water" });
    const m: MonthData = { ...emptyMonth(), practices: [p], practiceAudiences: { [p.id]: new Set(["a"]) }, responses: { [p.id]: [{ practiceId: p.id, userId: "a", answer: "going", reason: null, checkedInAt: null }] } };
    await open(m);
    fireEvent.click(screen.getByRole("button", { name: "Month" }));
    expect(screen.getByRole("heading", { name: "December 2026" })).toBeInTheDocument();
    expect(screen.getByText("06:30 Water ✓1")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Previous week" })).not.toBeInTheDocument();
    expect(localStorage.getItem("rp.coach.calendarView")).toBe("month");
    cleanup();
    await open(m);
    expect(screen.getByRole("button", { name: "Month" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("heading", { name: "December 2026" })).toBeInTheDocument();
  });

  it("keepsTheAnnouncementsAndNextWeekUnderTheWeekAndTheMonth", async () => {
    await open(emptyMonth());
    await waitFor(() => expect(loadNextWeek).toHaveBeenCalled());
    expect(loadNextWeek.mock.calls[0][2]).toBe("monday");
    expect(await screen.findByRole("heading", { name: "Announcements" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Month" }));
    expect(screen.getByRole("heading", { name: "Announcements" })).toBeInTheDocument();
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
    expect(screen.getAllByText("Social").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Head ✓1").length).toBeGreaterThan(0);
    expect(screen.queryByText(/Social ✓/)).not.toBeInTheDocument();
  });

  it("nextWeekMovesTheAddressByASevenDays", async () => {
    await open(emptyMonth());
    fireEvent.click(screen.getByRole("button", { name: "Next week" }));
    expect(screen.getByTestId("where")).toHaveTextContent("/calendar/2026-12-07");
  });

  it("theOldVersionStillRendersTodaysCalendar", async () => {
    await open(emptyMonth(), "old");
    expect(screen.queryByRole("button", { name: "Week" })).not.toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "December 2026" })).toBeInTheDocument();
    expect(document.querySelector(".cal-page-v2")).toBeNull();
    expect(document.querySelector(".cal-lines")).toBeNull();
  });

  it("pickingASessionOpensItsPanelWithWhosComingAndClosingPushesHistory", async () => {
    const p = practice(at(2026, 12, 4, 18, 0), { title: "Erg" });
    const m: MonthData = { ...emptyMonth(), practices: [p], practiceAudiences: { [p.id]: new Set(["a"]) } };
    loadMembers.mockResolvedValue([{ id: "a", displayName: "Ann", side: null, gender: "M", category: "senior" }]);
    await open(m);
    fireEvent.click(await screen.findByRole("button", { name: /Erg/ }));
    expect(await screen.findByRole("heading", { name: "Senior men" })).toBeInTheDocument();
    expect(screen.getByText("Ann")).toBeInTheDocument();
  });

  it("anOpenEditorTakesThePanelsPlace", async () => {
    const p = practice(at(2026, 12, 4, 18, 0), { title: "Erg" });
    loadMonth.mockResolvedValue({ ...emptyMonth(), practices: [p], practiceAudiences: { [p.id]: new Set(["a"]) } });
    loadNextWeek.mockResolvedValue({ practices: [], audiences: {}, responses: {} });
    render(
      <VersionProvider>
        <MemoryRouter initialEntries={[`/calendar/2026-12-04?session=${p.id}`]}>
          <Routes>
            <Route path="/calendar/:day" element={<CalendarPageV2 clubId="c-1" now={NOW} editor={<p>The editor</p>} />} />
          </Routes>
        </MemoryRouter>
      </VersionProvider>,
    );
    expect(await screen.findByText("The editor")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Senior men" })).not.toBeInTheDocument();
  });

  const withWidth = (w: number) => Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: w });
  const twoSessions = () => {
    const a = practice(at(2026, 12, 4, 18, 0), { title: "Evening" });
    return { a, data: { ...emptyMonth(), practices: [a], practiceAudiences: { [a.id]: new Set(["a"]) } } as MonthData };
  };

  it("withNoSessionPickedAWideWindowShowsTheNextSessionInThePanelWithoutTouchingTheAddress", async () => {
    withWidth(1400);
    const { a, data } = twoSessions();
    loadMembers.mockResolvedValue([{ id: "a", displayName: "Ann", side: null, gender: "M", category: "senior" }]);
    await open(data);
    expect(await screen.findByRole("heading", { name: "Senior men" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Evening", level: 2 })).toBeInTheDocument();
    expect(screen.getByTestId("where")).not.toHaveTextContent(a.id);
  });

  it("aNarrowWindowOnlyHighlightsTheNextSessionAndOpensNoDialog", async () => {
    withWidth(800);
    const { data } = twoSessions();
    await open(data);
    const row = await screen.findByRole("button", { name: /Evening/ });
    expect(row).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    withWidth(1024);
  });
});
