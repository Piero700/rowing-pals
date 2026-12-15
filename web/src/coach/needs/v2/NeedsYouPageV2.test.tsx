import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { NeedsYouProvider } from "../NeedsYouContext";
import { NeedsYouPageV2 } from "./NeedsYouPageV2";
import type { RosterData } from "../../predictions/rosterData";
import type { NeedsWeekData } from "../needsYouRules";
import { member, nextWeekFor, pastFour, mark, TODAY, weekData } from "../testData";
import type { SquadPredictions } from "../../predictions/computePredictions";
import type { PredictionRunner } from "../../predictions/usePredictions";

vi.mock("../../../lib/supabase", () => ({ getSupabase: () => ({}) }));
const loadNeedsWeek = vi.fn();
const loadNeedsProgress = vi.fn();
vi.mock("../needsYouService", () => ({
  loadNeedsWeek: (...a: unknown[]) => loadNeedsWeek(...a), loadNeedsProgress: (...a: unknown[]) => loadNeedsProgress(...a),
}));

const team = vi.hoisted(() => ({
  loadMyClubRole: vi.fn(), loadClubMembers: vi.fn(), loadSquads: vi.fn(),
  loadSquadCoaches: vi.fn(), loadFollowUps: vi.fn(), assignFollowUp: vi.fn(), clearFollowUp: vi.fn(),
}));
vi.mock("../../club/clubService", () => ({ loadMyClubRole: team.loadMyClubRole, loadClubMembers: team.loadClubMembers, loadSquads: team.loadSquads }));
vi.mock("../../club/coachingTeamService", () => ({
  loadSquadCoaches: team.loadSquadCoaches, loadFollowUps: team.loadFollowUps, assignFollowUp: team.assignFollowUp, clearFollowUp: team.clearFollowUp,
}));

const emptyRoster = (): RosterData => ({ profiles: [], squads: [], totals: [], sessions: [], twoKs: [], privateDetails: {}, declaredBests: [] });
const predictions: SquadPredictions = new Map();
const runner: PredictionRunner = () => Promise.resolve(predictions);

function club(): NeedsWeekData {
  const past = pastFour();
  const { nextWeek } = nextWeekFor(["ben"]);
  return weekData({ members: [member("ben", "Ben Carter"), member("amy", "Amy Moss", "F", "novice")], nextWeek, practices: past, marks: past.map((p) => mark(p, "amy", "absent")) });
}

function open() {
  loadNeedsWeek.mockResolvedValue(club());
  return render(
    <MemoryRouter initialEntries={["/"]}>
      <NeedsYouProvider clubId="c-1" now={TODAY} runner={runner}>
        <Routes><Route path="/" element={<NeedsYouPageV2 />} /></Routes>
      </NeedsYouProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  for (const fn of Object.values(team)) fn.mockReset();
  team.loadMyClubRole.mockResolvedValue({ id: "u-me", role: "owner" });
  team.loadClubMembers.mockResolvedValue([]);
  team.loadSquads.mockResolvedValue([]);
  team.loadSquadCoaches.mockResolvedValue(new Map());
  team.loadFollowUps.mockResolvedValue(new Map());
  team.assignFollowUp.mockResolvedValue(undefined);
  team.clearFollowUp.mockResolvedValue(undefined);
  localStorage.clear();
  loadNeedsWeek.mockReset();
  loadNeedsProgress.mockReset();
  loadNeedsProgress.mockResolvedValue(emptyRoster());
});

describe("This week", () => {
  test("pageHasOnePrimaryAction", async () => {
    const { container } = open();
    await screen.findByText("Ben Carter");
    const primaries = container.querySelectorAll(".ny-head .d-primary");
    expect(primaries).toHaveLength(1);
    expect(primaries[0]).toHaveTextContent("Add");
    expect(container.querySelector(".ny-head .cal-head-button")).not.toHaveClass("d-primary"); // Share week stays quiet
  });

  test("eachLineSaysWhenAndSince", async () => {
    open();
    await screen.findByText("Ben Carter");
    expect(screen.getByText("Tue 15 Dec 06:30 session · since Mon")).toBeInTheDocument();
    expect(screen.getByText("since 16 Nov")).toBeInTheDocument(); // Amy: no session, only a since
  });

  test("theTickIsNamedByItsLabelAndDescribedByWhatItDoes", async () => {
    open();
    await screen.findByText("Ben Carter");
    const tip = "Hides this line on this browser until tomorrow. It doesn’t fix it.";
    const button = screen.getAllByRole("button", { name: "Hide until tomorrow" })[0];
    expect(button).toHaveAccessibleDescription(tip);
    expect(button).toHaveAttribute("title", tip);
    expect(button).not.toHaveAttribute("aria-label");
  });

  test("hidingStillGoesThroughDismissals", async () => {
    open();
    await screen.findByText("Ben Carter");
    fireEvent.click(screen.getAllByRole("button", { name: "Hide until tomorrow" })[0]);
    expect(screen.queryByText("Ben Carter")).not.toBeInTheDocument();
    expect(screen.getByText("Done today: 1")).toBeInTheDocument();
    expect(localStorage.getItem("rowingpals.coach.needsYouDone")).toContain("notAnswered:ben");
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(screen.getByText("Ben Carter")).toBeInTheDocument();
  });

  test("theFixStaysThePrimaryAction", async () => {
    open();
    await screen.findByText("Ben Carter");
    expect(screen.getByRole("link", { name: "Remind" })).toHaveClass("ny-fix");
  });
});

const person = (id: string, displayName: string, isCoach: boolean) => ({ id, displayName, role: "member", category: "senior", isCoach, isRower: !isCoach, clubJoinedAt: null });
const squad = (id: string, name: string, memberIds: string[]) => ({ id, name, memberIds });
const people = [person("u-me", "Me Coach", true), person("u-sam", "Sam", true), person("u-old", "Olga", false)];

function Where() {
  return <p data-testid="where">{useLocation().pathname + useLocation().search}</p>;
}
function openAt(path: string, withRunner: PredictionRunner = runner) {
  loadNeedsWeek.mockResolvedValue(club());
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Where />
      <NeedsYouProvider clubId="c-1" now={TODAY} runner={withRunner}>
        <Routes><Route path="/" element={<NeedsYouPageV2 clubId="c-1" />} /></Routes>
      </NeedsYouProvider>
    </MemoryRouter>,
  );
}
const assigned = (key: string, coachId: string) => new Map([[key, { coachId, assignedAt: new Date(2026, 11, 10) }]]);

describe("This week coach and squad filters and assigned follow-ups", () => {
  test("coachMeWithNoSquadCoachesShowsEverythingAndThePrompt", async () => {
    openAt("/?coach=me");
    await screen.findByText("Ben Carter");
    expect(screen.getByText("Amy Moss")).toBeInTheDocument();
    expect(screen.getByText(/Pick the squads you coach in/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Club → Squads" })).toHaveAttribute("href", "/club#squads");
  });

  test("aSquadInTheAddressNarrowsTheLinesAndBoatLinesStay", async () => {
    team.loadSquads.mockResolvedValue([squad("s1", "Seniors", ["ben"]), squad("s2", "Novices", ["amy"])]);
    openAt("/?squad=s1");
    await screen.findByText("Ben Carter");
    await waitFor(() => expect(screen.queryByText("Amy Moss")).not.toBeInTheDocument());
    expect(screen.queryByText(/Pick the squads you coach in/)).not.toBeInTheDocument();
  });

  test("coachMeNarrowsToTheSquadsIAmLinkedTo", async () => {
    team.loadClubMembers.mockResolvedValue(people);
    team.loadSquads.mockResolvedValue([squad("s1", "Seniors", ["ben"]), squad("s2", "Novices", ["amy"])]);
    team.loadSquadCoaches.mockResolvedValue(new Map([["s1", ["u-me"]], ["s2", ["u-sam"]]]));
    openAt("/?coach=me");
    await screen.findByText("Ben Carter");
    await waitFor(() => expect(screen.queryByText("Amy Moss")).not.toBeInTheDocument());
  });

  test("aCoachIdThatIsNotACoachNowIsIgnoredInTheMenuAndInTheLinks", async () => {
    team.loadClubMembers.mockResolvedValue(people);
    team.loadSquads.mockResolvedValue([squad("s1", "Seniors", ["ben"])]);
    team.loadSquadCoaches.mockResolvedValue(new Map([["s1", ["u-old"]]]));
    openAt("/?coach=me");
    await screen.findByText("Ben Carter");
    fireEvent.click(screen.getByRole("button", { name: "Coach: Me" }));
    const coach = screen.getByRole("menu", { name: "Coach" });
    expect(within(coach).queryByRole("menuitemradio", { name: "Olga" })).toBeNull();
    expect(within(coach).getByRole("menuitemradio", { name: "Sam" })).toBeInTheDocument();
    // Olga's link doesn't count: nobody has a squad, so everything shows and the prompt appears.
    expect(screen.getByText("Amy Moss")).toBeInTheDocument();
    expect(screen.getByText(/Pick the squads you coach in/)).toBeInTheDocument();
  });

  test("changingTheFilterPushesToTheAddressKeepingTheOtherParams", async () => {
    team.loadClubMembers.mockResolvedValue(people);
    team.loadSquads.mockResolvedValue([squad("s1", "Seniors", ["ben"])]);
    openAt("/?x=1");
    await screen.findByText("Ben Carter");
    fireEvent.click(screen.getByRole("button", { name: "Squad: All" }));
    fireEvent.click(await screen.findByRole("menuitemradio", { name: "Seniors" }));
    expect(screen.getByTestId("where")).toHaveTextContent("/?x=1&squad=s1");
  });

  test("onlyOwnersAndCoOwnersGetAssignTo", async () => {
    team.loadClubMembers.mockResolvedValue(people);
    team.loadMyClubRole.mockResolvedValue({ id: "u-me", role: "admin" });
    openAt("/");
    await screen.findByText("Ben Carter");
    await waitFor(() => expect(team.loadMyClubRole).toHaveBeenCalled());
    expect(screen.queryByRole("combobox", { name: /^Assign/ })).toBeNull();
  });

  test("anOwnerAssignsALineToACoachAndSeesItAssigned", async () => {
    team.loadClubMembers.mockResolvedValue(people);
    openAt("/");
    await screen.findByText("Ben Carter");
    const menu = await screen.findByRole("combobox", { name: "Assign Ben Carter to…" });
    expect(within(menu).queryByRole("option", { name: "Olga" })).toBeNull();
    team.loadFollowUps.mockResolvedValue(assigned("notAnswered:ben", "u-sam"));
    fireEvent.change(menu, { target: { value: "u-sam" } });
    await waitFor(() => expect(team.assignFollowUp).toHaveBeenCalledWith(expect.anything(), "c-1", "notAnswered:ben", "u-sam"));
    expect(await screen.findByText("Assigned to Sam")).toBeInTheDocument();
    team.loadFollowUps.mockResolvedValue(new Map());
    fireEvent.click(screen.getByRole("button", { name: "Unassign Ben Carter" }));
    await waitFor(() => expect(team.clearFollowUp).toHaveBeenCalledWith(expect.anything(), "c-1", "notAnswered:ben"));
    await waitFor(() => expect(screen.queryByText("Assigned to Sam")).not.toBeInTheDocument());
  });

  test("yourOwnAssignedLinesSortFirstSayAssignedToYouAndCanBeCleared", async () => {
    team.loadClubMembers.mockResolvedValue(people);
    team.loadMyClubRole.mockResolvedValue({ id: "u-me", role: "admin" });
    team.loadFollowUps.mockResolvedValue(assigned("comingLess:amy", "u-me"));
    openAt("/");
    await screen.findByText("Assigned to you");
    const names = screen.getAllByRole("listitem").map((li) => li.querySelector(".ny-line-name strong")?.textContent).filter(Boolean);
    expect(names).toEqual(["Amy Moss", "Ben Carter"]);
    expect(screen.queryByRole("button", { name: /^Unassign/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Clear assignment for Amy Moss" }));
    await waitFor(() => expect(team.clearFollowUp).toHaveBeenCalledWith(expect.anything(), "c-1", "comingLess:amy"));
  });

  test("anAssignmentToSomeoneWhoIsNoLongerACoachSaysSoAndCanBeReassignedByTheOwner", async () => {
    team.loadClubMembers.mockResolvedValue(people);
    team.loadFollowUps.mockResolvedValue(assigned("notAnswered:ben", "u-old"));
    openAt("/");
    expect(await screen.findByText("Assigned to Olga (no longer a coach)")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Unassign Ben Carter" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Assign Ben Carter to…" })).toBeInTheDocument();
  });

  test("anAssignmentWhoseLineIsGoneIsNotShown", async () => {
    team.loadClubMembers.mockResolvedValue(people);
    team.loadFollowUps.mockResolvedValue(assigned("notAnswered:nobody", "u-sam"));
    openAt("/");
    await screen.findByText("Ben Carter");
    await waitFor(() => expect(team.loadFollowUps).toHaveBeenCalled());
    expect(screen.queryByText(/Assigned to/)).toBeNull();
  });

  test("aFailedAssignShowsTheMessageBesideTheLineAndTheListStays", async () => {
    team.loadClubMembers.mockResolvedValue(people);
    team.assignFollowUp.mockRejectedValue(new Error("This needs the latest database update. Ask the club owner to run it."));
    openAt("/");
    await screen.findByText("Ben Carter");
    fireEvent.change(await screen.findByRole("combobox", { name: "Assign Ben Carter to…" }), { target: { value: "u-sam" } });
    expect(await screen.findByRole("alert")).toHaveTextContent("This needs the latest database update.");
    expect(screen.getByText("Ben Carter")).toBeInTheDocument();
  });

  test("theTotalsFollowTheFilterAndASmallLineSaysWhatIsShown", async () => {
    team.loadSquads.mockResolvedValue([squad("s1", "Senior men", ["ben"]), squad("s2", "Novice women", ["amy"])]);
    openAt("/");
    await screen.findByText("Ben Carter");
    const attendance = () => screen.getByRole("button", { name: /^Attendance · 4 wks/ });
    expect(within(attendance()).getByText("0%")).toBeInTheDocument();
    expect(screen.queryByText(/^Showing:/)).toBeNull();
    cleanup();
    openAt("/?squad=s1");
    await screen.findByText("Ben Carter");
    await waitFor(() => expect(within(attendance()).getByText("—")).toBeInTheDocument());
    expect(screen.getByText("Showing: Senior men")).toBeInTheDocument();
  });

  test("theShowingLineNamesTheCoachAndTheSquad", async () => {
    team.loadClubMembers.mockResolvedValue(people);
    team.loadSquads.mockResolvedValue([squad("s1", "Senior men", ["ben"])]);
    openAt("/?coach=me&squad=s1");
    expect(await screen.findByText("Showing: Me · Senior men")).toBeInTheDocument();
  });

  test("theShowingLineIsOnlyForAFilterThatNarrows", async () => {
    openAt("/?coach=me");
    await screen.findByText("Ben Carter");
    await screen.findByText(/Pick the squads you coach in/);
    expect(screen.queryByText(/^Showing:/)).toBeNull();
  });

  test("myOwnIdInTheAddressShowsAsMe", async () => {
    team.loadClubMembers.mockResolvedValue(people);
    team.loadSquads.mockResolvedValue([squad("s1", "Senior men", ["ben"])]);
    team.loadSquadCoaches.mockResolvedValue(new Map([["s1", ["u-me"]]]));
    openAt("/?coach=u-me");
    expect(await screen.findByText("Showing: Me")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Coach: Me" })).toBeInTheDocument();
  });

  test("theAssignSelectIsDisabledWhileItsWriteIsInFlight", async () => {
    team.loadClubMembers.mockResolvedValue(people);
    let finish: () => void = () => {};
    team.assignFollowUp.mockReturnValue(new Promise<void>((resolve) => { finish = resolve; }));
    openAt("/");
    await screen.findByText("Ben Carter");
    const menu = await screen.findByRole("combobox", { name: "Assign Ben Carter to…" });
    fireEvent.change(menu, { target: { value: "u-sam" } });
    await waitFor(() => expect(menu).toBeDisabled());
    finish();
    await waitFor(() => expect(menu).toBeEnabled());
  });

  test("gettingFasterCountsOnlyTheChosenSquadsRowers", async () => {
    // Ben is predicted 1.0 s/500m faster than four weeks ago, Amy 0.5 slower.
    const profile = (id: string, name: string) => ({
      id, display_name: name, avatar_path: null, category: "senior", gender: "M", is_private: false, is_coach: false, weekly_target_m: 0, created_at: "2026-01-01",
    });
    const pred = (split: number) => ({ confidenceScore: "High", predictedTotalTimeSeconds: split * 4 }) as never;
    const days = (a: number, b: number) => new Map([["2026-11-16", pred(a)], ["2026-12-13", pred(b)]]);
    const answers: SquadPredictions = new Map([["ben", days(104, 103)], ["amy", days(104, 104.5)]]);
    loadNeedsProgress.mockResolvedValue({
      ...emptyRoster(), profiles: [profile("ben", "Ben Carter"), profile("amy", "Amy Moss")],
      sessions: [{ user_id: "ben", session_date: "2026-12-10" }, { user_id: "amy", session_date: "2026-12-10" }],
    });
    team.loadSquads.mockResolvedValue([squad("s1", "Senior men", ["ben"]), squad("s2", "Novice women", ["amy"])]);
    const faster = () => screen.getByRole("button", { name: /^2k trend · 4 wks/ });
    openAt("/", async () => answers);
    await waitFor(() => expect(within(faster()).getByText("1 of 2")).toBeInTheDocument());
    cleanup();
    openAt("/?squad=s2", async () => answers);
    await waitFor(() => expect(within(faster()).getByText("0 of 1")).toBeInTheDocument());
    cleanup();
    openAt("/?squad=s1", async () => answers);
    await waitFor(() => expect(within(faster()).getByText("1 of 1")).toBeInTheDocument());
  });
});
