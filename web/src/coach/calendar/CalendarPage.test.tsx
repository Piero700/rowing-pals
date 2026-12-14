import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Link, MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { beforeEach, vi } from "vitest";
import type { Practice } from "../rules/calendarTypes";
import { at, event, practice, water, workout } from "../rules/testFixtures";
import { CalendarPage } from "./CalendarPage";
import type { MonthData, NextWeekData } from "./calendarTypes";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({}) }));
const loadMonth = vi.fn();
const loadNextWeek = vi.fn();
const loadAnnouncements = vi.fn();
vi.mock("../announcements/announcementService", () => ({
  loadAnnouncements: (...a: unknown[]) => loadAnnouncements(...a),
  loadAuthorNames: async () => ({ "u-1": "Sarah Lin" }),
}));
vi.mock("./calendarService", () => ({
  loadMonth: (...a: unknown[]) => loadMonth(...a),
  loadNextWeek: (...a: unknown[]) => loadNextWeek(...a),
}));
const loadChallenges = vi.fn();
vi.mock("../club/challengeService", () => ({ loadChallenges: (...a: unknown[]) => loadChallenges(...a) }));
const loadErgEvents = vi.fn();
vi.mock("../club/ergEventService", () => ({ loadErgEvents: (...a: unknown[]) => loadErgEvents(...a) }));
let wide = true;
vi.mock("../shell/useWide", () => ({ useWide: () => wide }));

// Today is Friday 4 December 2026, 12:00.
const NOW = at(2026, 12, 4, 12);
const emptyMonth = (): MonthData => ({
  weekStartsOn: "monday", from: at(2026, 11, 30), to: at(2027, 1, 4), practices: [], practiceAudiences: {}, responses: {},
  events: [], eventAudiences: {}, eventResponses: {}, waterSessions: [], waterBoats: {}, terms: [], workouts: [], squadNames: {},
});
const answers = (p: Practice, going: number, cant: number, none: number) => {
  const ids = (n: number, tag: string) => Array.from({ length: n }, (_, i) => `${tag}${i}`);
  const [g, c, n] = [ids(going, "g"), ids(cant, "c"), ids(none, "n")];
  return {
    audience: new Set([...g, ...c, ...n]),
    responses: [...g.map((u) => ({ practiceId: p.id, userId: u, answer: "going" as const, reason: null, checkedInAt: null })),
      ...c.map((u) => ({ practiceId: p.id, userId: u, answer: "cant" as const, reason: null, checkedInAt: null }))],
  };
};
const withCounts = (m: MonthData, p: Practice, going: number, cant: number, none: number): MonthData => {
  const a = answers(p, going, cant, none);
  return { ...m, practiceAudiences: { ...m.practiceAudiences, [p.id]: a.audience }, responses: { ...m.responses, [p.id]: a.responses } };
};

function Where() {
  const l = useLocation();
  return <div data-testid="where">{l.pathname}</div>;
}

async function open(month: MonthData, path = "/calendar/2026-12-04", next: NextWeekData = { practices: [], audiences: {}, responses: {} }) {
  loadMonth.mockResolvedValue(month);
  loadNextWeek.mockResolvedValue(next);
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/calendar" element={<CalendarPage clubId="c-1" now={NOW} />} />
        <Route path="/calendar/:day" element={<CalendarPage clubId="c-1" now={NOW} />} />
      </Routes>
      <Where />
    </MemoryRouter>,
  );
  await screen.findByRole("heading", { name: "Calendar" });
  await waitFor(() => expect(loadMonth).toHaveBeenCalled());
}

beforeEach(() => {
  wide = true;
  loadMonth.mockReset();
  loadNextWeek.mockReset();
  loadAnnouncements.mockReset();
  loadAnnouncements.mockResolvedValue([]);
  loadChallenges.mockReset();
  loadChallenges.mockResolvedValue([]);
  loadErgEvents.mockReset();
  loadErgEvents.mockResolvedValue([]);
});

describe("the month", () => {
  it("chosenWeekOpensIntoChips", async () => {
    const p = practice(at(2026, 12, 4, 6, 30), { title: "Water" });
    await open(withCounts({ ...emptyMonth(), practices: [p] }, p, 3, 1, 2));
    const chip = await screen.findByLabelText("06:30, 3 available");
    expect(chip).toHaveTextContent("06:30");
    expect(chip).toHaveTextContent("3");
    expect(chip.querySelector("svg")).not.toBeNull();
  });

  it("cancelledPracticeHasNoChip", async () => {
    const p = practice(at(2026, 12, 4, 7, 0), { title: "Water", cancelled: true });
    await open({ ...emptyMonth(), practices: [p] });
    await screen.findByText("Cancelled");
    expect(screen.queryByLabelText(/^07:00/)).not.toBeInTheDocument();
  });

  it("aDayOutsideTheOpenWeekHasDotsNotChips", async () => {
    const p = practice(at(2026, 12, 15, 6, 30));
    await open({ ...emptyMonth(), practices: [p] });
    await screen.findByRole("button", { name: /^Tue 15 Dec/ });
    expect(screen.queryByLabelText(/^06:30/)).not.toBeInTheDocument();
  });

  it("tappingADayOpensItsWeek", async () => {
    await open(emptyMonth());
    fireEvent.click(await screen.findByRole("button", { name: /^Wed 9 Dec/ }));
    expect(screen.getByTestId("where")).toHaveTextContent("/calendar/2026-12-09");
  });

  it("theArrowsLoadTheOtherMonth", async () => {
    await open(emptyMonth());
    fireEvent.click(await screen.findByRole("button", { name: "Next month" }));
    expect(screen.getByTestId("where")).toHaveTextContent("/calendar/2027-01-01");
    await waitFor(() => expect(loadMonth).toHaveBeenLastCalledWith(expect.anything(), "c-1", new Date(2027, 0, 1)));
  });

  it("todayButtonShowsOnlyAwayFromThisWeek", async () => {
    await open(emptyMonth());
    await screen.findByRole("heading", { name: "December 2026" });
    expect(screen.queryByRole("button", { name: "Today" })).not.toBeInTheDocument();
  });
});

describe("the day", () => {
  it("practiceCardShowsCounts", async () => {
    const p = practice(at(2026, 12, 4, 6, 30), { title: "Water", place: "Boathouse" });
    await open(withCounts({ ...emptyMonth(), practices: [p] }, p, 3, 1, 2));
    expect(await screen.findByText("3 available")).toBeInTheDocument();
    expect(screen.getByText("1 can’t")).toBeInTheDocument();
    expect(screen.getByText("2 no answer")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Water · Boathouse/ })).toHaveAttribute("href", `/calendar/practice/${p.id}?day=2026-12-04`);
  });

  it("todayAndTomorrowShowTogether", async () => {
    await open(emptyMonth());
    expect(await screen.findByText("Today · Fri 4 Dec")).toBeInTheDocument();
    expect(screen.getByText("Tomorrow · Sat 5 Dec")).toBeInTheDocument();
    expect(screen.getAllByText(/^Nothing on\./)).toHaveLength(2);
  });

  it("landSessionShowsInsidePractice", async () => {
    const p = practice(at(2026, 12, 4, 6, 30), { title: "Water", minutes: 90 });
    const w = { ...workout("07:00:00", "2026-12-04"), title: "Steady 6k", zone: "UT2" };
    await open({ ...emptyMonth(), practices: [p], workouts: [w] });
    const land = await screen.findAllByText(/Land session · Steady 6k/);
    expect(land).toHaveLength(1);
    // It sits in the practice's card: one card, not two.
    const card = land[0].closest(".cal-card") as HTMLElement;
    expect(within(card).getByRole("link", { name: /Water/ })).toBeInTheDocument();
    expect(card.querySelectorAll(".cal-card")).toHaveLength(0);
    expect(screen.getAllByRole("link", { name: /Land session/ })).toHaveLength(1);
  });

  it("boatsPlannedShowInsideThePracticeToo", async () => {
    const p = practice(at(2026, 12, 4, 6, 30), { title: "Water", minutes: 90 });
    const s = water(at(2026, 12, 4, 6, 30), { practiceId: p.id });
    await open({ ...emptyMonth(), practices: [p], waterSessions: [s], waterBoats: { [s.id]: { boats: 4, rowers: 12, sent: 0 } } });
    const link = await screen.findByRole("link", { name: /Boats/ });
    expect(link).toHaveTextContent("4 boats crewed · 12 rowers · not sent");
    expect(link).toHaveAttribute("href", `/boats/session/${s.id}`);
    expect(screen.queryByText(/^Water · Water$/)).not.toBeInTheDocument();
  });

  it("practiceCardBoatsLine", async () => {
    const p = practice(at(2026, 12, 4, 6, 30), { title: "Water", minutes: 90 });
    const s = water(at(2026, 12, 4, 6, 30), { practiceId: p.id });
    await open({ ...emptyMonth(), practices: [p], waterSessions: [s], waterBoats: { [s.id]: { boats: 2, rowers: 9, sent: 2 } } });
    expect(await screen.findByRole("link", { name: /Boats/ })).toHaveTextContent("2 boats crewed · 9 rowers · sent");
  });

  it("aLandSessionOutsideAPracticeHasItsOwnCardWithNotepad", async () => {
    const w = { ...workout("18:00:00", "2026-12-04"), title: "Pyramid" };
    await open({ ...emptyMonth(), workouts: [w] });
    expect(await screen.findByRole("link", { name: /Land session · Pyramid/ })).toHaveAttribute("href", `/workouts/${w.id}`);
    expect(screen.getByRole("link", { name: "Notepad for Pyramid" })).toBeInTheDocument();
  });

  it("aWaterSessionOnItsOwnHasABoatsLine", async () => {
    const s = water(at(2026, 12, 4, 9, 0), { title: "Sunday row" });
    await open({ ...emptyMonth(), waterSessions: [s] });
    const link = await screen.findByRole("link", { name: /Water · Sunday row/ });
    expect(link).toHaveTextContent("No boats yet");
  });

  it("aRaceShowsHowManyCanRace", async () => {
    const e = { ...event("2026-12-04"), place: "Putney", note: null, asksAvailability: true, squadIds: [] };
    const m = { ...emptyMonth(), events: [e], eventAudiences: { [e.id]: new Set(["a", "b", "c"]) }, eventResponses: { [e.id]: [{ eventId: e.id, userId: "a", canCome: true, reason: null }] } };
    await open(m);
    expect((await screen.findAllByText("1 can race · 0 can’t · 2 no answer")).length).toBeGreaterThan(0);
  });

  it("takeRegisterOnlyTodayOrEarlier", async () => {
    const today = practice(at(2026, 12, 4, 17, 0), { title: "Erg" });
    const tomorrow = practice(at(2026, 12, 5, 9, 0), { title: "Water" });
    const cancelled = practice(at(2026, 12, 4, 6, 0), { title: "Early", cancelled: true });
    await open({ ...emptyMonth(), practices: [cancelled, today, tomorrow] });
    const links = await screen.findAllByRole("link", { name: "Take register" });
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute("href", `/calendar/register/${today.id}`);
  });

  it("anEarlierDayHasTakeRegister", async () => {
    const past = practice(at(2026, 12, 2, 6, 30), { title: "Water" });
    await open({ ...emptyMonth(), practices: [past] }, "/calendar/2026-12-02");
    expect(await screen.findByRole("link", { name: "Take register" })).toBeInTheDocument();
    expect(screen.queryByText(/^Tomorrow/)).not.toBeInTheDocument();
  });
});

describe("Add", () => {
  it("addMenuListsTenKinds", async () => {
    await open(emptyMonth());
    fireEvent.click((await screen.findAllByRole("button", { name: /^Add/ }))[0]);
    const items = within(screen.getByRole("menu")).getAllByRole("menuitem");
    expect(items.map((i) => i.querySelector(".cal-menu-title")?.textContent)).toEqual([
      "Practice", "Weights session", "Mixed session", "Announcement", "Challenge", "Erg event", "Land session", "Water session", "Race or regatta", "Other event",
    ]);
    expect(items[1]).toHaveAttribute("href", "/calendar/practice/new?day=2026-12-04&kind=weights");
    expect(items[3]).toHaveAttribute("href", "/announcements/new");
    expect(items[4]).toHaveAttribute("href", "/challenges/new");
    expect(items[5]).toHaveAttribute("href", "/challenges/event/new");
    expect(items[9]).toHaveAttribute("href", "/calendar/event/new?day=2026-12-04&kind=event");
  });

  it("escapeClosesTheMenu", async () => {
    await open(emptyMonth());
    fireEvent.click((await screen.findAllByRole("button", { name: /^Add/ }))[0]);
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });
});

describe("the page", () => {
  it("headerButtonsLinkToTheirPages", async () => {
    await open(emptyMonth());
    expect(screen.getByRole("link", { name: "Share week" })).toHaveAttribute("href", "/calendar/share");
    expect(screen.getByRole("link", { name: "Who’s available" })).toHaveAttribute("href", "/calendar/available");
  });

  it("nextWeekAndUpcomingEventsSitUnderTheMonth", async () => {
    const e = { ...event("2026-12-12"), name: "Head of the River", place: null, note: null, asksAvailability: false, squadIds: [] };
    const next = practice(at(2026, 12, 8, 6, 30), { title: "Water" });
    const a = answers(next, 1, 0, 1);
    await open({ ...emptyMonth(), events: [e] }, "/calendar/2026-12-04", { practices: [next], audiences: { [next.id]: a.audience }, responses: { [next.id]: a.responses } });
    expect(await screen.findByText("Next week’s availability")).toBeInTheDocument();
    expect(screen.getByText("1 of 2 rowers have answered. Tue 06:30 Water: 1 available.")).toBeInTheDocument();
    expect(screen.getByText("Races and events coming up")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Head of the River/ })).toHaveAttribute("href", `/calendar/event/${e.id}`);
  });

  const challenge = (id: string, title: string, startsOn: string, endsOn: string) =>
    ({ id, clubId: "c-1", kind: "target", title, targetM: 100_000, squadIds: [], startsOn, endsOn });

  it("challengesOnNowAndComingUpListSoonestFirstAndLinkToTheChallenge", async () => {
    loadChallenges.mockResolvedValue([
      challenge("ch-2", "Squad battle", "2026-12-20", "2027-01-10"),
      challenge("ch-1", "100km in December", "2026-12-01", "2026-12-31"),
      challenge("ch-0", "November", "2026-11-01", "2026-11-30"),
    ]);
    await open(emptyMonth());
    expect(await screen.findByRole("heading", { name: "Challenges and erg events" })).toBeInTheDocument();
    const links = screen.getAllByRole("link", { name: /100km in December|Squad battle|November/ });
    // Finished ones are left out; the one on now comes before the one coming up.
    expect(links.map((l) => l.getAttribute("href"))).toEqual(["/challenges/ch-1", "/challenges/ch-2"]);
    expect(links[0]).toHaveTextContent("Personal target · 1 – 31 Dec · 28 days left");
    expect(links[1]).toHaveTextContent("Starts Sun 20 Dec");
    expect(screen.getByText("Tap one to see how it’s going, change it or delete it. New ones come from Add.")).toBeInTheDocument();
  });

  const ergEvent = (id: string, title: string, startsAt: Date, endsAt: Date) => ({ id, clubId: "c-1", title, distanceM: 2000, durationMs: null, startsAt, endsAt });

  it("ergEventsComeFirstSoonestFirstThenChallengesAndFinishedOnesAreLeftOut", async () => {
    loadChallenges.mockResolvedValue([challenge("ch-1", "100km in December", "2026-12-01", "2026-12-31")]);
    loadErgEvents.mockResolvedValue([
      ergEvent("e-2", "Club 2k day", at(2026, 12, 12, 9), at(2026, 12, 12, 12)),
      ergEvent("e-1", "Tuesday 2k", at(2026, 12, 4, 9), at(2026, 12, 4, 12)),
      ergEvent("e-0", "Old 2k", at(2026, 11, 7, 9), at(2026, 11, 7, 12)),
    ]);
    await open(emptyMonth());
    expect(await screen.findByRole("heading", { name: "Challenges and erg events" })).toBeInTheDocument();
    const links = screen.getAllByRole("link", { name: /100km in December|Club 2k day|Tuesday 2k|Old 2k/ });
    expect(links.map((l) => l.getAttribute("href"))).toEqual(["/challenges/event/e-1", "/challenges/event/e-2", "/challenges/ch-1"]);
    expect(links[0]).toHaveTextContent("Erg event · 2k · On until 12:00");
    expect(links[1]).toHaveTextContent("Erg event · 2k · Starts Sat 12 Dec 09:00");
  });

  it("ergEventsAloneStillShowTheSectionAndOneThatCannotBeReadLeavesOnlyItsKindOut", async () => {
    loadErgEvents.mockResolvedValue([ergEvent("e-1", "Tuesday 2k", at(2026, 12, 4, 9), at(2026, 12, 4, 12))]);
    await open(emptyMonth());
    expect(await screen.findByRole("link", { name: /Tuesday 2k/ })).toBeInTheDocument();
    cleanup();
    loadChallenges.mockResolvedValue([challenge("ch-1", "100km in December", "2026-12-01", "2026-12-31")]);
    loadErgEvents.mockRejectedValue(new Error("down"));
    await open(emptyMonth());
    expect(await screen.findByRole("link", { name: /100km in December/ })).toBeInTheDocument();
  });

  it("challengesAreLeftOutWhenThereAreNoneOrTheyCannotBeRead", async () => {
    loadChallenges.mockResolvedValue([]);
    await open(emptyMonth());
    await waitFor(() => expect(loadChallenges).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("heading", { name: "Challenges and erg events" })).not.toBeInTheDocument();
    loadChallenges.mockRejectedValue(new Error("down"));
    cleanup();
    await open(emptyMonth());
    await waitFor(() => expect(loadChallenges).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole("heading", { name: "Challenges and erg events" })).not.toBeInTheDocument();
  });

  const note = (id: string, heading: string, posted: Date, expires: Date) =>
    ({ id, clubId: "c-1", heading, message: null, expiresAt: expires, createdBy: "u-1", createdAt: posted });

  it("announcementsListLiveAndEndedWithLinksToTheEditor", async () => {
    loadAnnouncements.mockResolvedValue([
      note("a-1", "Kit order closes Friday", at(2026, 12, 3, 18, 20), at(2026, 12, 10, 18, 20)),
      note("a-2", "Erg room closed", at(2026, 11, 25, 9), at(2026, 11, 28, 9)),
    ]);
    await open(emptyMonth());
    expect(await screen.findByRole("heading", { name: "Announcements" })).toBeInTheDocument();
    expect(screen.getByText("1 on rowers’ Feeds")).toBeInTheDocument();
    const live = screen.getByRole("link", { name: /Kit order closes Friday/ });
    expect(live).toHaveAttribute("href", "/announcements/a-1");
    expect(live).toHaveTextContent("Sarah Lin · posted Thu 3 Dec · until Thu 10 Dec, 18:20");
    const ended = screen.getByRole("link", { name: /Erg room closed/ });
    expect(ended).toHaveClass("an-ended");
    expect(ended).toHaveTextContent("Sarah Lin · ended Sat 28 Nov");
    expect(loadAnnouncements.mock.calls[0][1]).toBe("c-1");
  });

  it("announcementsAreLeftOutWhenThereAreNone", async () => {
    loadAnnouncements.mockResolvedValue([]);
    await open(emptyMonth());
    await waitFor(() => expect(loadAnnouncements).toHaveBeenCalled());
    expect(screen.queryByRole("heading", { name: "Announcements" })).not.toBeInTheDocument();
  });

  it("announcementsThatCannotBeReadSaySoWithTryAgain", async () => {
    loadAnnouncements.mockRejectedValueOnce(new Error("down"));
    loadAnnouncements.mockResolvedValue([
      note("a-1", "Kit order", at(2026, 12, 3, 18, 20), at(2026, 12, 10, 18, 20)),
    ]);
    await open(emptyMonth());
    expect(await screen.findByText("Couldn’t load the announcements. down")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Kit order")).toBeInTheDocument();
    expect(screen.queryByText(/Couldn’t load the announcements/)).not.toBeInTheDocument();
  });

  it("aSlowerEarlierMonthNeverOverwritesTheCurrentOne", async () => {
    const jan = practice(at(2027, 1, 5, 6, 30), { title: "Jan practice" });
    const feb = practice(at(2027, 2, 9, 6, 30), { title: "Feb practice" });
    let resolveJan: (m: MonthData) => void = () => {};
    loadMonth.mockResolvedValueOnce(emptyMonth());
    loadMonth.mockImplementationOnce(() => new Promise<MonthData>((r) => { resolveJan = r; }));
    loadMonth.mockResolvedValueOnce({ ...emptyMonth(), practices: [feb] });
    loadNextWeek.mockResolvedValue({ practices: [], audiences: {}, responses: {} });
    render(
      <MemoryRouter initialEntries={["/calendar/2026-12-04"]}>
        <Link to="/calendar/2027-01-05">go jan</Link>
        <Link to="/calendar/2027-02-09">go feb</Link>
        <Routes><Route path="/calendar/:day" element={<CalendarPage clubId="c-1" now={NOW} />} /></Routes>
      </MemoryRouter>,
    );
    await screen.findByRole("heading", { name: "December 2026" });
    fireEvent.click(screen.getByText("go jan"));
    // While January loads, December's month is not left on screen.
    expect(screen.queryByRole("heading", { name: "December 2026" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("go feb"));
    expect(await screen.findByRole("heading", { name: "February 2027" })).toBeInTheDocument();
    resolveJan({ ...emptyMonth(), practices: [jan] });
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.getByRole("heading", { name: "February 2027" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "January 2027" })).not.toBeInTheDocument();
    expect(screen.getByText(/Feb practice/)).toBeInTheDocument();
    expect(screen.queryByText(/Jan practice/)).not.toBeInTheDocument();
  });

  it("aFailedNextWeekFailsTheLoadToo", async () => {
    loadMonth.mockResolvedValue(emptyMonth());
    loadNextWeek.mockRejectedValue(new Error("no attendance"));
    render(<MemoryRouter initialEntries={["/calendar"]}><Routes><Route path="/calendar" element={<CalendarPage clubId="c-1" now={NOW} />} /></Routes></MemoryRouter>);
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t load the calendar. no attendance");
  });

  it("afterAFailedLoadThereIsNoLoadingAndTryAgainReloads", async () => {
    loadMonth.mockRejectedValueOnce(new Error("offline"));
    loadMonth.mockResolvedValueOnce(emptyMonth());
    loadNextWeek.mockResolvedValue({ practices: [], audiences: {}, responses: {} });
    render(<MemoryRouter initialEntries={["/calendar"]}><Routes><Route path="/calendar" element={<CalendarPage clubId="c-1" now={NOW} />} /></Routes></MemoryRouter>);
    await screen.findByRole("alert");
    expect(screen.queryByText("Loading…")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "December 2026" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("todayAppearsWhenAnotherWeekIsOpenAndGoesBack", async () => {
    await open(emptyMonth(), "/calendar/2026-12-16");
    const today = await screen.findByRole("button", { name: "Today" });
    fireEvent.click(today);
    expect(screen.getByTestId("where")).toHaveTextContent("/calendar/2026-12-04");
    await waitFor(() => expect(screen.queryByRole("button", { name: "Today" })).not.toBeInTheDocument());
  });

  it("aFailedLoadSaysSo", async () => {
    loadMonth.mockRejectedValue(new Error("offline"));
    loadNextWeek.mockResolvedValue({ practices: [], audiences: {}, responses: {} });
    render(<MemoryRouter initialEntries={["/calendar"]}><Routes><Route path="/calendar" element={<CalendarPage clubId="c-1" now={NOW} />} /></Routes></MemoryRouter>);
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t load the calendar. offline");
  });

  it("narrowStacksTheSameThings", async () => {
    wide = false;
    const p = practice(at(2026, 12, 4, 6, 30), { title: "Water" });
    await open({ ...emptyMonth(), practices: [p] });
    expect(await screen.findByLabelText(/^06:30/)).toBeInTheDocument();
    expect(document.querySelector(".cal-layout")).not.toHaveClass("cal-wide");
  });
});
