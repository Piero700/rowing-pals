import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, vi } from "vitest";
import type { ClubMember, Practice, PracticeAnswer, RowerCategory, RowerGender, RowingSide } from "../rules/calendarTypes";
import { at, event, practice } from "../rules/testFixtures";
import type { AvailabilityWeekData } from "./calendarTypes";
import { WhosAvailablePage } from "./WhosAvailablePage";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({}) }));
const { loadSquads } = vi.hoisted(() => ({ loadSquads: vi.fn() }));
vi.mock("../club/clubService", () => ({ loadMyClubRole: async () => ({ id: "me", role: "owner" }), loadClubMembers: async () => [], loadSquads }));
vi.mock("../club/coachingTeamService", () => ({ loadSquadCoaches: async () => new Map(), loadFollowUps: async () => new Map() }));
const loadAvailabilityWeek = vi.fn();
const loadMembers = vi.fn();
vi.mock("./calendarService", () => ({
  loadAvailabilityWeek: (...a: unknown[]) => loadAvailabilityWeek(...a),
  loadMembers: (...a: unknown[]) => loadMembers(...a),
}));
const crew = vi.hoisted(() => ({ loadCrewRequests: vi.fn(), askForCrew: vi.fn() }));
vi.mock("./crewRequests", async (importActual) => ({ ...(await importActual<typeof import("./crewRequests")>()), ...crew }));
let wide = true;
vi.mock("../shell/useWide", () => ({ useWide: () => wide }));

// Today is Wednesday 2 December 2026, 12:00; next week starts Monday 7 December.
const NOW = at(2026, 12, 2, 12);
const member = (id: string, name: string, gender: RowerGender | null, category: RowerCategory, side: RowingSide | null = "bow"): ClubMember =>
  ({ id, displayName: name, side, gender, category });
const tom = member("u-tom", "Tom Ashworth", "M", "senior");
const ben = member("u-ben", "Ben Carter", "M", "senior", "stroke");
const alice = member("u-alice", "Alice Whitfield", "F", "senior", "cox");
const leo = member("u-leo", "Leo Park", "M", "novice");
const nina = member("u-nina", "Nina Rao", "F", "novice");
const members = [tom, ben, alice, leo, nina];

const monday = practice(at(2026, 12, 7, 6, 30), { title: "Water", place: "Boathouse" });
const wednesday = practice(at(2026, 12, 9, 17, 0), { title: "Erg" });
const answer = (p: Practice, m: ClubMember, a: PracticeAnswer | null) => ({ practiceId: p.id, userId: m.id, answer: a, reason: null, checkedInAt: null });

function weekOf(practices: Practice[], o: Partial<AvailabilityWeekData> = {}): AvailabilityWeekData {
  return {
    weekStartsOn: "monday", days: Array.from({ length: 7 }, (_, i) => at(2026, 12, 7 + i)), practices,
    audiences: {
      [monday.id]: new Set([tom.id, ben.id, alice.id, leo.id, nina.id]),
      [wednesday.id]: new Set([tom.id, alice.id, leo.id, nina.id]),
    },
    responses: {
      [monday.id]: [answer(monday, tom, "going"), answer(monday, ben, "cant"), answer(monday, alice, "going"), answer(monday, nina, "going")],
      [wednesday.id]: [answer(wednesday, tom, "going")],
    },
    events: [], eventAudiences: {}, eventResponses: {}, ...o,
  };
}

async function open(week: AvailabilityWeekData = weekOf([monday, wednesday]), ready = "Senior men, 2 rowers", query = "") {
  loadAvailabilityWeek.mockResolvedValue(week);
  loadMembers.mockResolvedValue(members);
  render(
    <MemoryRouter initialEntries={[`/calendar/available${query}`]}>
      <Routes><Route path="/calendar/available" element={<WhosAvailablePage clubId="c-1" now={NOW} />} /></Routes>
    </MemoryRouter>,
  );
  await screen.findByRole("button", { name: ready });
}

beforeEach(() => {
  loadSquads.mockReset().mockResolvedValue([]);
  loadAvailabilityWeek.mockReset();
  crew.loadCrewRequests.mockReset().mockResolvedValue(null);
  crew.askForCrew.mockReset().mockResolvedValue(undefined);
  loadMembers.mockReset();
  wide = true;
});

describe("the week by group", () => {
  it("fourGroupsWithTicks", async () => {
    await open();
    for (const name of ["Senior men, 2 rowers", "Senior women, 1 rower", "Novice men, 1 rower", "Novice women, 1 rower"]) {
      expect(screen.getByRole("button", { name })).toBeInTheDocument();
    }
    expect(screen.queryByRole("button", { name: /^Not set/ })).not.toBeInTheDocument();
    expect(loadAvailabilityWeek).toHaveBeenCalledWith(expect.anything(), "c-1", "next", NOW);
    const tick = (who: string, when: string) => screen.getByRole("img", { name: new RegExp(`^${who}, ${when}, `) });
    expect(tick("Tom Ashworth", "Mon 06:30")).toHaveTextContent("✓");
    expect(tick("Ben Carter", "Mon 06:30")).toHaveTextContent("✗");
    expect(tick("Leo Park", "Mon 06:30")).toHaveTextContent("–");
    // The foot: Senior men can come Monday: Tom only.
    expect(screen.getByLabelText("1 senior men can come Mon 06:30")).toHaveTextContent("1");
    expect(screen.getAllByText("Can come")).toHaveLength(4);
  });

  it("notInvitedCellIsEmpty", async () => {
    await open();
    const cell = screen.getByRole("img", { name: "Ben Carter, Wed 17:00, not invited" });
    expect(cell).toHaveTextContent("");
  });

  it("aGroupClosesAndOpens", async () => {
    await open();
    const header = screen.getByRole("button", { name: "Senior men, 2 rowers" });
    fireEvent.click(header);
    expect(header).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("img", { name: /^Tom Ashworth, Mon/ })).not.toBeInTheDocument();
    // The Can come row stays.
    expect(screen.getByLabelText("1 senior men can come Mon 06:30")).toBeInTheDocument();
    fireEvent.click(header);
    expect(screen.getByRole("img", { name: /^Tom Ashworth, Mon/ })).toBeInTheDocument();
  });

  it("weekFitsWithoutSideScroll", async () => {
    // Ten practices (the iPhone scrolls past nine): on the web every one shares the width, at 1440 as at any width.
    const ten = Array.from({ length: 10 }, (_, i) => practice(at(2026, 12, 7 + (i % 7), 6 + i, 0), { title: "Water" }));
    await open(weekOf(ten, { audiences: { [ten[0].id]: new Set([tom.id]) } }), "Senior men, 1 rower");
    const grid = screen.getAllByRole("table")[0];
    expect(grid.style.getPropertyValue("--av-columns")).toBe("10");
    expect(within(grid).getAllByRole("button")).toHaveLength(10);
    expect(grid.closest(".av-card")).not.toHaveStyle({ overflowX: "auto" });
    expect(document.querySelector(".av-scroll")).toBeNull();
  });
});

describe("the picked session", () => {
  it("pickedPracticeListsOnlyAvailable", async () => {
    await open();
    // Nothing has started yet: the first practice is picked.
    expect(screen.getByRole("heading", { name: /Mon 7 Dec · 06:30 water/ })).toBeInTheDocument();
    const list = (name: string) => screen.queryByRole("link", { name: new RegExp(name) });
    expect(list("Tom Ashworth")).toBeInTheDocument();
    expect(list("Alice Whitfield")).toBeInTheDocument();
    expect(list("Nina Rao")).toBeInTheDocument();
    expect(list("Ben Carter")).not.toBeInTheDocument();
    expect(list("Leo Park")).not.toBeInTheDocument();
    expect(screen.queryByText(/Can’t|No answer/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Senior men, 1 of 2" })).toBeInTheDocument();
    // Picking Wednesday from the week grid changes the list.
    fireEvent.click(within(screen.getAllByRole("table")[0]).getByRole("button", { name: "Show Wed 17:00" }));
    expect(screen.getByRole("heading", { name: /Wed 9 Dec · 17:00 erg/ })).toBeInTheDocument();
    expect(list("Tom Ashworth")).toBeInTheDocument();
    expect(list("Alice Whitfield")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Senior men, 1 of 1" })).toBeInTheDocument();
  });

  it("coxPill", async () => {
    await open();
    const alicesRow = screen.getByRole("link", { name: /Alice Whitfield/ });
    expect(within(alicesRow).getByText("COX")).toBeInTheDocument();
    // Tom shows his side, not a pill.
    const tomsRow = screen.getByRole("link", { name: /Tom Ashworth/ });
    expect(within(tomsRow).getByText("Bow side")).toBeInTheDocument();
    expect(within(tomsRow).queryByText("COX")).not.toBeInTheDocument();
  });

  it("planBoatsLinkOpensWaterSession", async () => {
    await open();
    expect(screen.getByRole("link", { name: "Plan boats for this session" })).toHaveAttribute("href", `/boats/new?practice=${monday.id}`);
  });

  it("atAGlanceCountsAndPicks", async () => {
    await open();
    const row = screen.getByRole("button", { name: "Wed 17:00, Erg: 1 available, 0 can’t" });
    expect(screen.getByRole("button", { name: "Mon 06:30, Water: 3 available, 1 can’t" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(row);
    expect(row).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("of 5 rowers")).toBeInTheDocument();
  });

  it("nobodyYet", async () => {
    await open(weekOf([monday, wednesday], { responses: {} }));
    expect(screen.getByText("Nobody yet.")).toBeInTheDocument();
  });
});

describe("the page", () => {
  it("captionSaysWhoHasAnswered", async () => {
    await open();
    expect(screen.getByText("Mon 7 Dec – Sun 13 Dec · 2 of 5 rowers have answered every session · Whole club")).toBeInTheDocument();
  });

  it("racesShowHowManyCanRace", async () => {
    const head = { ...event("2026-12-12"), place: "Putney", note: null, asksAvailability: true, squadIds: [], name: "Head of the River" };
    await open(weekOf([monday], {
      events: [head],
      eventAudiences: { [head.id]: new Set([tom.id, ben.id, leo.id]) },
      eventResponses: { [head.id]: [{ eventId: head.id, userId: tom.id, canCome: true, reason: null }, { eventId: head.id, userId: ben.id, canCome: false, reason: null }] },
    }));
    const card = screen.getByRole("link", { name: /Head of the River/ });
    expect(card).toHaveTextContent("1 can race · 1 can’t · 1 no answer");
    expect(card).toHaveAttribute("href", `/calendar/event/${head.id}`);
  });

  it("noPracticesSaysSo", async () => {
    loadAvailabilityWeek.mockResolvedValue(weekOf([]));
    loadMembers.mockResolvedValue(members);
    render(<MemoryRouter><WhosAvailablePage clubId="c-1" now={NOW} /></MemoryRouter>);
    expect(await screen.findByText(/No sessions this week yet/)).toBeInTheDocument();
  });

  it("thisWeekLoadsThisWeek", async () => {
    await open();
    fireEvent.click(screen.getByRole("button", { name: "This week" }));
    await waitFor(() => expect(loadAvailabilityWeek).toHaveBeenLastCalledWith(expect.anything(), "c-1", "this", NOW));
  });

  it("theWeekInTheAddressIsTheWeekShown", async () => {
    await open(undefined, undefined, "?week=2026-12-09");
    expect(loadAvailabilityWeek).toHaveBeenCalledWith(expect.anything(), "c-1", new Date(2026, 11, 9), NOW);
    expect(screen.getByRole("link", { name: "Calendar" })).toHaveAttribute("href", "/calendar/2026-12-07");
  });

  it("theSquadInTheAddressNarrowsThePeopleAndTheCaption", async () => {
    loadSquads.mockResolvedValue([{ id: "s1", name: "First eight", memberIds: [tom.id] }]);
    await open(undefined, "Senior men, 1 rower", "?squad=s1");
    expect(await screen.findByText(/ of 1 rower.* · First eight$/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Novice men/ })).not.toBeInTheDocument();
  });

  it("aSlowerLoadForTheOtherWeekNeverOverwritesTheNewerOne", async () => {
    await open();
    let releaseNext!: (w: AvailabilityWeekData) => void;
    loadAvailabilityWeek.mockImplementationOnce(() => new Promise((r) => { releaseNext = r; }));
    fireEvent.click(screen.getByRole("button", { name: "This week" }));
    // Back to next week before this week's answer comes; the answer for this week then arrives late.
    loadAvailabilityWeek.mockResolvedValueOnce(weekOf([wednesday]));
    fireEvent.click(screen.getByRole("button", { name: "Next week" }));
    await screen.findByRole("heading", { name: /Wed 9 Dec · 17:00 erg/ });
    releaseNext(weekOf([monday]));
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.getByRole("heading", { name: /Wed 9 Dec · 17:00 erg/ })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /Mon 7 Dec/ })).not.toBeInTheDocument();
  });

  it("showsTheDatabaseMessageWithTryAgain", async () => {
    loadAvailabilityWeek.mockRejectedValueOnce(new Error("permission denied"));
    loadMembers.mockResolvedValue(members);
    render(<MemoryRouter><WhosAvailablePage clubId="c-1" now={NOW} /></MemoryRouter>);
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t load availability. permission denied");
    loadAvailabilityWeek.mockResolvedValueOnce(weekOf([monday]));
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByRole("button", { name: "Senior men, 2 rowers" });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("onANarrowWindowTheSessionSitsUnderAtAGlance", async () => {
    wide = false;
    await open();
    const glance = screen.getByRole("heading", { name: "At a glance" });
    const available = screen.getByRole("heading", { name: "Available" });
    expect(glance.compareDocumentPosition(available) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe("ask for a crew", () => {
  it("isHiddenUntilTheDatabaseHasIt", async () => {
    await open();
    await waitFor(() => expect(crew.loadCrewRequests).toHaveBeenCalled());
    expect(screen.queryByRole("button", { name: "Ask for a crew" })).not.toBeInTheDocument();
  });

  it("asksThoseWhoHaventAnsweredAndAnyTicked", async () => {
    crew.loadCrewRequests.mockResolvedValue([]);
    await open();
    fireEvent.click(await screen.findByRole("button", { name: "Ask for a crew" }));
    const dialog = within(screen.getByRole("dialog", { name: "Ask for a crew" }));
    expect(dialog.getByText("“We want to send out an 8 on Mon 7 Dec at 06:30. Are you available?”")).toBeInTheDocument();
    // Only Leo hasn't answered Monday.
    expect(dialog.getByRole("checkbox", { name: "Leo Park" })).toBeChecked();
    expect(dialog.getByRole("checkbox", { name: "Tom Ashworth" })).not.toBeChecked();
    fireEvent.click(dialog.getByRole("button", { name: "a coxed 4" }));
    fireEvent.click(dialog.getByRole("checkbox", { name: "Tom Ashworth" }));
    crew.loadCrewRequests.mockResolvedValue([{ id: "r-1", boatType: "4+", rowerIds: [leo.id, tom.id] }]);
    fireEvent.click(dialog.getByRole("button", { name: "Ask 2" }));
    expect(await screen.findByText("Asked for a coxed 4")).toBeInTheDocument();
    expect(crew.askForCrew).toHaveBeenCalledWith(expect.anything(), monday.id, "4+", [leo.id, tom.id]);
    expect(screen.getByText("1 of 2 available · 1 no answer")).toBeInTheDocument();
  });

  it("keepsTheDialogOpenWhenItFails", async () => {
    crew.loadCrewRequests.mockResolvedValue([]);
    crew.askForCrew.mockRejectedValue(new Error("This session has started."));
    await open();
    fireEvent.click(await screen.findByRole("button", { name: "Ask for a crew" }));
    fireEvent.click(screen.getByRole("button", { name: "Ask 1" }));
    expect(await screen.findByText("Couldn’t ask them. This session has started.")).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Ask for a crew" })).toBeInTheDocument();
  });
});
