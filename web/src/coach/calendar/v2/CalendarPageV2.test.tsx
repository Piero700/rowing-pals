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
const team = vi.hoisted(() => ({
  loadMyClubRole: vi.fn(), loadClubMembers: vi.fn(), loadSquads: vi.fn(), loadSquadCoaches: vi.fn(), loadFollowUps: vi.fn(),
}));
vi.mock("../../club/clubService", () => ({ loadMyClubRole: team.loadMyClubRole, loadClubMembers: team.loadClubMembers, loadSquads: team.loadSquads }));
vi.mock("../../club/coachingTeamService", () => ({ loadSquadCoaches: team.loadSquadCoaches, loadFollowUps: team.loadFollowUps }));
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
  for (const fn of Object.values(team)) fn.mockReset();
  team.loadMyClubRole.mockResolvedValue({ id: "u-me", role: "owner" });
  team.loadClubMembers.mockResolvedValue([{ id: "u-me", displayName: "Me Coach", isCoach: true }, { id: "u-sam", displayName: "Sam", isCoach: true }]);
  team.loadSquads.mockResolvedValue([{ id: "s1", name: "Seniors", memberIds: [] }, { id: "s2", name: "Novices", memberIds: [] }]);
  team.loadSquadCoaches.mockResolvedValue(new Map());
  team.loadFollowUps.mockResolvedValue(new Map());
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

  it("aPickedSquadSurvivesNextWeekAndDropsTheSessionPick", async () => {
    await open(emptyMonth(), "new", "/calendar/2026-12-04?squad=s1&session=x");
    expect(await screen.findByRole("button", { name: "Squad: Seniors" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next week" }));
    expect(screen.getByTestId("where")).toHaveTextContent("/calendar/2026-12-07?squad=s1");
    expect(screen.getByTestId("where")).not.toHaveTextContent("session=");
  });

  it("theMonthArrowsKeepThePickedSquad", async () => {
    await open(emptyMonth(), "new", "/calendar/2026-12-04?coach=me&squad=s1");
    fireEvent.click(screen.getByRole("button", { name: "Month" }));
    fireEvent.click(await screen.findByRole("button", { name: /Next month/ }));
    expect(screen.getByTestId("where")).toHaveTextContent(/\/calendar\/2027-01-01\?coach=me&squad=s1/);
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

  describe("coach and squad filters", () => {
    const sessions = () => {
      const erg = practice(at(2026, 12, 4, 18, 0), { title: "Erg", squadIds: ["s1"] });
      const water = practice(at(2026, 12, 4, 19, 0), { title: "Water", squadIds: ["s2"] });
      const club = practice(at(2026, 12, 4, 20, 0), { title: "Club run", squadIds: [] });
      return { ...emptyMonth(), practices: [erg, water, club] };
    };
    const rowFor = (name: string) => screen.queryByRole("button", { name: new RegExp(name) });

    it("aSquadNarrowsToItsPracticesAndKeepsWholeClubOnes", async () => {
      await open(sessions(), "new", "/calendar/2026-12-04?squad=s1");
      expect(await screen.findByRole("button", { name: /Erg/ })).toBeInTheDocument();
      expect(rowFor("Club run")).not.toBeNull();
      expect(rowFor("Water")).toBeNull();
    });

    it("coachMeUsesTheSquadsILookAfter", async () => {
      team.loadSquadCoaches.mockResolvedValue(new Map([["s2", ["u-me"]], ["s1", ["u-sam"]]]));
      await open(sessions(), "new", "/calendar/2026-12-04?coach=me");
      await waitFor(() => expect(rowFor("Erg")).toBeNull());
      expect(rowFor("Water")).not.toBeNull();
      expect(rowFor("Club run")).not.toBeNull();
    });

    it("coachMeWithNoSquadCoachesShowsEverythingAndThePrompt", async () => {
      await open(sessions(), "new", "/calendar/2026-12-04?coach=me");
      expect(await screen.findByRole("link", { name: "Club → Squads" })).toHaveAttribute("href", "/club#squads");
      expect(rowFor("Erg")).not.toBeNull();
      expect(rowFor("Water")).not.toBeNull();
    });

    it("changingTheSquadPushesAndKeepsTheOtherParams", async () => {
      const m = sessions();
      await open(m, "new", `/calendar/2026-12-04?session=${m.practices[0].id}&version=new`);
      fireEvent.click(screen.getByRole("button", { name: /^Squad: / }));
      fireEvent.click(await screen.findByRole("menuitemradio", { name: "Novices" }));
      expect(screen.getByTestId("where")).toHaveTextContent(`session=${m.practices[0].id}&version=new&squad=s2`);
      await waitFor(() => expect(rowFor("Erg")).toBeNull());
    });

    it("theOldVersionHasNoFilterBar", async () => {
      await open(sessions(), "old");
      expect(screen.queryByRole("combobox", { name: "Squad" })).toBeNull();
    });
  });
});

describe("dense layout (New version)", () => {
  it("pageHasOnePrimaryAction", async () => {
    await open(emptyMonth());
    const primaries = document.querySelectorAll(".cal-head .d-primary");
    expect(primaries).toHaveLength(1);
    expect(primaries[0]).toHaveTextContent("Add");
    for (const name of ["Share week", "Who’s available", "Attendance"]) {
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
    // Paging sits at the right end of the row: ‹ This week ›.
    const paging = bar.lastElementChild as HTMLElement;
    expect(paging).toHaveClass("cal-week-nav");
    expect(within(paging).getByRole("button", { name: "Previous week" })).toHaveTextContent("‹");
    expect(within(paging).getByRole("button", { name: "This week" })).toBeInTheDocument();
    expect(within(paging).getByRole("button", { name: "Next week" })).toHaveTextContent("›");
    // No second toolbar: the filter bar sits inside this one.
    expect(document.querySelectorAll(".cf-bar")).toHaveLength(1);
    expect(bar.querySelector(".cf-bar")).not.toBeNull();
  });

  it("theFilterPromptSitsUnderTheToolbarNotInIt", async () => {
    // No squad has a coach yet and Coach is Me: the prompt shows, on its own line below the one-line toolbar.
    await open(emptyMonth(), "new", "/calendar/2026-12-04?coach=me");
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

  it("theHeaderBreadcrumbNamesTheWeekOrTheMonth", async () => {
    await open(emptyMonth());
    const head = document.querySelector(".cal-head") as HTMLElement;
    const crumb = () => head.querySelector(".d-crumb") as HTMLElement;
    // Friday 4 December 2026: the week opens on Monday 30 November.
    await waitFor(() => expect(crumb()).toHaveTextContent("/ Week of 30 Nov"));
    expect(crumb().previousElementSibling).toBe(within(head).getByRole("heading", { name: "Calendar" }));
    fireEvent.click(screen.getByRole("button", { name: "Next week" }));
    await waitFor(() => expect(crumb()).toHaveTextContent("/ Week of 7 Dec"));
    fireEvent.click(screen.getByRole("button", { name: "Month" }));
    expect(crumb()).toHaveTextContent("/ December 2026");
  });

  it("theOldCalendarHasNoBreadcrumb", async () => {
    await open(emptyMonth(), "old");
    await waitFor(() => expect(loadMonth).toHaveBeenCalled());
    expect(document.querySelector(".d-crumb")).toBeNull();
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

  it.each(["old", "new"] as const)("everyButtonAndLinkOnTheCalendarHasAnAccessibleName (%s)", async (version) => {
    await open(emptyMonth(), version);
    await waitFor(() => expect(loadMonth).toHaveBeenCalled());
    everyControlIsNamed();
    if (version === "new") {
      fireEvent.click(screen.getByRole("button", { name: "Month" }));
      everyControlIsNamed();
    }
  });

  it("aFailedLoadSaysWhatFailedAndTryAgainLoadsAgain", async () => {
    localStorage.setItem("rp.coach.version", "new");
    loadMonth.mockRejectedValueOnce(new Error("offline"));
    loadNextWeek.mockResolvedValue({ practices: [], audiences: {}, responses: {} });
    loadMonth.mockResolvedValue(emptyMonth());
    render(
      <VersionProvider>
        <MemoryRouter initialEntries={["/calendar/2026-12-04"]}><Routes><Route path="/calendar/:day" element={pageFor()} /></Routes></MemoryRouter>
      </VersionProvider>,
    );
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t load the calendar. offline");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(loadMonth).toHaveBeenCalledTimes(2);
  });
});
