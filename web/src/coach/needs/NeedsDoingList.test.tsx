import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, test, vi } from "vitest";
import type { RosterData } from "../predictions/rosterData";
import { NeedsDoingList } from "./NeedsDoingList";
import { NeedsYouProvider, useNeedsDoing } from "./NeedsYouContext";
import { SquadTotalsCard } from "./SquadTotalsCard";
import { mark, member, nextWeekFor, pastFour, TODAY, weekData } from "./testData";

vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({}) }));
const s = vi.hoisted(() => ({
  loadNeedsWeek: vi.fn(), loadNeedsProgress: vi.fn(), loadMyClubRole: vi.fn(), loadClubMembers: vi.fn(), loadSquads: vi.fn(), loadSquadCoaches: vi.fn(),
  loadFollowUps: vi.fn(), assignFollowUp: vi.fn(), clearFollowUp: vi.fn(), loadFollowUpsDone: vi.fn(), setFollowUpsDone: vi.fn(),
}));
vi.mock("./needsYouService", () => ({ loadNeedsWeek: s.loadNeedsWeek, loadNeedsProgress: s.loadNeedsProgress }));
vi.mock("./followUpDoneService", () => ({ loadFollowUpsDone: s.loadFollowUpsDone, setFollowUpsDone: s.setFollowUpsDone }));
vi.mock("../club/clubService", () => ({ loadMyClubRole: s.loadMyClubRole, loadClubMembers: s.loadClubMembers, loadSquads: s.loadSquads }));
const club = vi.hoisted(() => ({ loadClubNeeds: vi.fn(), remindFee: vi.fn() }));
vi.mock("./clubNeedsService", () => ({ loadClubNeeds: club.loadClubNeeds }));
vi.mock("../payments/feeService", () => ({ remindFee: club.remindFee }));
vi.mock("../club/coachingTeamService", () => ({ loadSquadCoaches: s.loadSquadCoaches, loadFollowUps: s.loadFollowUps, assignFollowUp: s.assignFollowUp, clearFollowUp: s.clearFollowUp }));

const roster: RosterData = { profiles: [], squads: [], totals: [], sessions: [], twoKs: [], privateDetails: {}, declaredBests: [] };
const coach = (id: string, displayName: string) => ({ id, displayName, isCoach: true });

function Both() {
  const { view, doing } = useNeedsDoing();
  return <><NeedsDoingList clubId="c-1" doing={doing} /><SquadTotalsCard view={view} /></>;
}
async function open(path = "/") {
  render(<MemoryRouter initialEntries={[path]}><NeedsYouProvider clubId="c-1" now={TODAY} runner={() => Promise.resolve(new Map())}><Both /></NeedsYouProvider></MemoryRouter>);
  await screen.findByText(/haven’t answered|Nothing left|Hasn’t said/);
}

beforeEach(() => {
  for (const fn of Object.values(s)) fn.mockReset();
  for (const fn of Object.values(club)) fn.mockReset();
  club.loadClubNeeds.mockResolvedValue([]);
  const past = pastFour();
  const { nextWeek } = nextWeekFor(["ben", "tom"], [], "Ergs");
  s.loadNeedsWeek.mockResolvedValue(weekData({
    members: [member("ben", "Ben Carter"), member("tom", "Tom Ash")], nextWeek, practices: past, marks: past.map((p) => mark(p, "ben", "present")),
  }));
  s.loadNeedsProgress.mockResolvedValue(roster);
  s.loadMyClubRole.mockResolvedValue({ id: "u-me", role: "owner" });
  s.loadClubMembers.mockResolvedValue([coach("u-me", "Me"), coach("u-sam", "Sam")]);
  s.loadSquads.mockResolvedValue([{ id: "s1", name: "Seniors", memberIds: ["ben"] }]);
  s.loadSquadCoaches.mockResolvedValue(new Map());
  s.loadFollowUps.mockResolvedValue(new Map());
  s.loadFollowUpsDone.mockResolvedValue(new Map());
  s.setFollowUpsDone.mockResolvedValue(undefined);
  s.assignFollowUp.mockResolvedValue(undefined);
});

describe("Needs doing", () => {
  test("theSquadNumbersOpenTheirPagesOnTheSameSquadAndWeeks", async () => {
    await open("/?squad=s1");
    expect(await screen.findByRole("link", { name: /^Attendance/ })).toHaveAttribute("href", "/calendar/attendance?span=weeks&squad=s1");
    expect(screen.getByRole("link", { name: /^2k trend/ })).toHaveAttribute("href", "/rowers?squad=s1");
  });

  test("aGroupOpensToItsNamesAndRemindsThemAll", async () => {
    await open();
    expect(screen.getByRole("heading", { name: "Needs doing 1" })).toBeInTheDocument();
    expect(decodeURIComponent(screen.getByRole("link", { name: "Remind all" }).getAttribute("href") ?? "")).toContain("Hi Ben and Tom");
    expect(screen.queryByText("Ben Carter")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^2 rowers haven’t answered for next week/ }));
    expect(screen.getByText("Ben Carter")).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Remind" })).toHaveLength(2);
  });

  test("tickTakesItOffAndUndoBringsItBack", async () => {
    await open();
    s.loadFollowUpsDone.mockResolvedValue(new Map(["ben", "tom"].map((id) => [`notAnswered:2026-12-14:${id}`, { facts: "0 of 1", doneBy: "u-me" }])));
    fireEvent.click(screen.getByRole("button", { name: /^Done: 2 rowers/ }));
    expect(await screen.findByText("Nothing left to do for these two weeks.")).toBeInTheDocument();
    expect(s.setFollowUpsDone.mock.calls[0][2]).toHaveLength(2);
    expect(s.setFollowUpsDone.mock.calls[0][3]).toBe(true);
    s.loadFollowUpsDone.mockResolvedValue(new Map());
    fireEvent.click(await screen.findByRole("button", { name: /^Undo: / }));
    expect(await screen.findByRole("button", { name: /^Done: 2 rowers/ })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("heading", { name: "Needs doing 1" })).toHaveFocus());
    expect(s.setFollowUpsDone.mock.calls[1][3]).toBe(false);
  });

  test("aFailedTickSaysWhyAndKeepsTheLine", async () => {
    s.setFollowUpsDone.mockRejectedValue(new Error("The database needs updating."));
    await open();
    fireEvent.click(screen.getByRole("button", { name: /^Done: 2 rowers/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("The database needs updating.");
    expect(screen.getByRole("button", { name: /^Done: 2 rowers/ })).toBeEnabled();
  });

  test("assigningAGroupAssignsEveryLine", async () => {
    await open();
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "u-sam" } });
    await waitFor(() => expect(s.assignFollowUp).toHaveBeenCalledTimes(2));
    expect(s.assignFollowUp.mock.calls.map((c) => c[2])).toEqual(["notAnswered:2026-12-14:ben", "notAnswered:2026-12-14:tom"]);
  });

  test("anAssignedGroupSaysWhoAndCanBeUnassigned", async () => {
    s.loadFollowUps.mockResolvedValue(new Map(["ben", "tom"].map((id) => [`notAnswered:2026-12-14:${id}`, { coachId: "u-me", assignedAt: TODAY }])));
    s.clearFollowUp.mockResolvedValue(undefined);
    await open();
    const menu = screen.getByRole("combobox");
    expect(menu).toHaveDisplayValue("Assigned to you");
    fireEvent.change(menu, { target: { value: "" } });
    await waitFor(() => expect(s.clearFollowUp).toHaveBeenCalledTimes(2));
  });

  test("oneCoachHasNobodyToAssignTo", async () => {
    s.loadClubMembers.mockResolvedValue([coach("u-me", "Me")]);
    await open();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });

  test("theSquadInTheAddressNarrowsTheListAndTheTotals", async () => {
    await open("/?squad=s1");
    expect(await screen.findByText("Ben Carter")).toBeInTheDocument();
    expect(screen.queryByText("Tom Ash")).not.toBeInTheDocument();
    const card = screen.getByRole("region", { name: "Squad · last 4 weeks" });
    expect(within(card).getByRole("link", { name: /^Attendance/ })).toHaveTextContent("100%4 of 4 marks");
    expect(within(card).getByRole("link", { name: /^Erg km/ })).toHaveTextContent("1 rower");
  });

  test("whatCantBeReadIsADashNotZero", async () => {
    s.loadNeedsProgress.mockRejectedValue(new Error("offline"));
    await open();
    expect(await screen.findByRole("alert")).toHaveTextContent("offline");
    expect(screen.getByRole("link", { name: /^Erg km/ })).toHaveTextContent("—");
    expect(screen.getByRole("link", { name: /^2k trend/ })).toHaveTextContent("Couldn’t be worked out");
  });

  test("theClubsJobsShowWithTheirMarkAndOneButtonEach", async () => {
    club.loadClubNeeds.mockResolvedValue([
      { kind: "feeOverdue", key: "fee-overdue:f1", stamp: "s", name: "Membership 2026/27", text: "2 people haven’t paid · was due Fri 11 Dec", group: null, facts: [],
        badge: "£", fix: "remindFee", fixLabel: "Remind the 2", feeId: "f1", userIds: ["ben", "tom"], to: "/payments/f1?show=owed" },
      { kind: "raceEntriesClosing", key: "race:e1", stamp: "s", name: "Head of the Cam", text: "Entries close Mon 11 Jan · W8+ not entered yet", group: null, facts: [],
        badge: "R", fix: "open", fixLabel: "Open entries", to: "/races/e1?tab=entries" },
    ]);
    club.remindFee.mockResolvedValue(2);
    await open();
    const fee = (await screen.findByText("Membership 2026/27")).closest("li") as HTMLElement;
    expect(within(fee).getByText("£")).toBeInTheDocument();
    expect(within(fee).getByText("2 people haven’t paid · was due Fri 11 Dec")).toBeInTheDocument();
    const race = screen.getByText("Head of the Cam").closest("li") as HTMLElement;
    expect(within(race).getByRole("link", { name: "Open entries" })).toHaveAttribute("href", "/races/e1?tab=entries");
    expect(within(race).getByRole("button", { name: "Done: Head of the Cam" })).toBeInTheDocument();
    // Fees come before the race, and both before answers.
    const names = [...document.querySelectorAll(".ny-lines > li strong")].map((x) => x.textContent);
    expect(names.slice(0, 2)).toEqual(["Membership 2026/27", "Head of the Cam"]);

    const before = s.loadNeedsWeek.mock.calls.length;
    fireEvent.click(within(fee).getByRole("button", { name: "Remind the 2" }));
    await waitFor(() => expect(club.remindFee).toHaveBeenCalledWith({}, "f1", ["ben", "tom"]));
    await waitFor(() => expect(s.loadNeedsWeek.mock.calls.length).toBeGreaterThan(before));
  });

  test("aFeeReminderThatFailsSaysWhyBesideIt", async () => {
    club.loadClubNeeds.mockResolvedValue([
      { kind: "feeOverdue", key: "fee-overdue:f1", stamp: "s", name: "Membership", text: "1 person hasn’t paid · was due Fri 11 Dec", group: null, facts: [],
        badge: "£", fix: "remindFee", fixLabel: "Remind the 1", feeId: "f1", userIds: ["ben"] },
    ]);
    club.remindFee.mockRejectedValue(new Error("Only admins can do that."));
    await open();
    fireEvent.click(await screen.findByRole("button", { name: "Remind the 1" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Only admins can do that.");
  });
});
