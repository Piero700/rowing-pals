import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AttendanceMark, ClubMember, ClubTerm, RegisterMark } from "../rules/calendarTypes";
import { at, practice } from "../rules/testFixtures";
import { AttendancePage } from "./AttendancePage";

let wide = true;
vi.mock("../shell/useWide", () => ({ useWide: () => wide }));
vi.mock("../../lib/supabase", () => ({ getSupabase: () => ({ tag: "client" }) }));
const svc = vi.hoisted(() => ({ loadTerms: vi.fn(), loadMembers: vi.fn(), loadSquads: vi.fn(), loadClubPractices: vi.fn(), loadMarksFor: vi.fn() }));
vi.mock("./calendarService", async (importActual) => ({ ...(await importActual<typeof import("./calendarService")>()), ...svc }));

const member = (id: string, displayName: string): ClubMember => ({ id, displayName, side: null, gender: null, category: null });
const tom = member("u-tom", "Tom Ashworth");
const ben = member("u-ben", "Ben Carter");
const leo = member("u-leo", "Leo Park");
const nina = member("u-nina", "Nina Rao");
const term: ClubTerm = { id: "t-1", name: "Michaelmas", startsOn: "2026-10-05", endsOn: "2026-12-11" };
const now = at(2026, 12, 9, 12);

const mark = (userId: string, m: RegisterMark): AttendanceMark => ({ practiceId: "p-1", userId, mark: m, setBy: null, setAt: at(2026, 12, 1) });
// Tom 2 of 2 (100%), Ben 1 of 2 (50%), Leo 0 of 1 (0%), Nina nothing counted; Ben's excused mark is left out.
const marks = [
  mark(tom.id, "present"), mark(tom.id, "late"),
  mark(ben.id, "present"), mark(ben.id, "absent"), mark(ben.id, "excused"),
  mark(leo.id, "absent"),
];

beforeEach(() => {
  wide = true;
  vi.clearAllMocks();
  svc.loadTerms.mockResolvedValue([term]);
  svc.loadMembers.mockResolvedValue([tom, ben, leo, nina]);
  svc.loadSquads.mockResolvedValue([
    { id: "s-a", name: "Novice men", memberIds: [leo.id] },
    { id: "s-b", name: "Senior women", memberIds: [tom.id, ben.id] },
    { id: "s-c", name: "Empty", memberIds: [] },
  ]);
  svc.loadClubPractices.mockResolvedValue([practice(at(2026, 12, 1, 6, 30), { id: "p-1" })]);
  svc.loadMarksFor.mockResolvedValue(marks);
});

const open = async () => {
  render(<MemoryRouter><AttendancePage clubId="c-1" now={now} /></MemoryRouter>);
  await screen.findByRole("heading", { name: "By squad" });
};
const lastRange = () => {
  const [, , from, to] = svc.loadClubPractices.mock.calls[svc.loadClubPractices.mock.calls.length - 1];
  return [from as Date, to as Date];
};
const names = (card: HTMLElement) => within(card).getAllByRole("listitem").map((li) => li.querySelector(".att-name")?.textContent);
const column = (heading: string) => screen.getByRole("heading", { name: heading }).closest(".att-column") as HTMLElement;

describe("AttendancePage", () => {
  it("opensOnTheFourWeeksAndSquadItsLinkNames", async () => {
    render(<MemoryRouter initialEntries={["/calendar/attendance?span=weeks&squad=s-a"]}><AttendancePage clubId="c-1" now={now} /></MemoryRouter>);
    await screen.findByRole("heading", { name: "By squad" });
    expect(screen.getByRole("radio", { name: "4 weeks" })).toBeChecked();
    expect(names(column("By squad"))).toEqual(["Novice men"]);
    expect(names(column("By rower"))).toEqual(["Leo Park"]);
    fireEvent.change(screen.getByRole("combobox", { name: "Squad" }), { target: { value: "" } });
    expect(names(column("By squad"))).toHaveLength(3);
  });

  it("periodsThisTermFourWeeksCustom", async () => {
    await open();
    expect(screen.getByText("Michaelmas · 5 Oct – 11 Dec")).toBeInTheDocument();
    // This term: from the term's first day to today (the day after, exclusive).
    let [from, to] = lastRange();
    expect([from, to]).toEqual([at(2026, 10, 5), at(2026, 12, 10)]);
    expect(screen.getByRole("link", { name: "Edit dates" })).toHaveAttribute("href", "/club#season");

    fireEvent.click(screen.getByRole("radio", { name: "4 weeks" }));
    await waitFor(() => expect(lastRange()[0]).toEqual(at(2026, 11, 12)));
    [from, to] = lastRange();
    expect([from, to]).toEqual([at(2026, 11, 12), at(2026, 12, 10)]);

    fireEvent.click(screen.getByRole("radio", { name: "Custom" }));
    // Starts four weeks back to today; the dates can be given either way round.
    expect(screen.getByLabelText("From")).toHaveValue("2026-11-12");
    expect(screen.getByLabelText("To")).toHaveValue("2026-12-09");
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-12-05" } });
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2026-12-02" } });
    await waitFor(() => expect(lastRange()).toEqual([at(2026, 12, 2), at(2026, 12, 6)]));
  });

  it("onlyStartedUncancelledPracticesCount", async () => {
    svc.loadClubPractices.mockResolvedValue([
      practice(at(2026, 12, 1, 6, 30), { id: "p-done" }),
      practice(at(2026, 12, 2, 6, 30), { id: "p-off", cancelled: true }),
      practice(at(2026, 12, 9, 17, 30), { id: "p-later" }),
    ]);
    await open();
    await waitFor(() => expect(svc.loadMarksFor).toHaveBeenCalledWith(expect.anything(), ["p-done"]));
  });

  it("bySquadAndByRowerSideBySide", async () => {
    await open();
    const squads = column("By squad");
    const rowers = column("By rower");
    expect(squads.parentElement).toBe(rowers.parentElement);
    expect(squads.parentElement).toHaveClass("att-columns-wide");
    expect(within(squads).getByText("3 of 4 sessions")).toBeInTheDocument(); // Senior women: tom 2 + ben 1 of 4 counted
    expect(within(rowers).getByText("Senior women · 2 of 2")).toBeInTheDocument();
    expect(screen.getByText("Lowest first")).toBeInTheDocument();
  });

  it("stacksWhenNarrow", async () => {
    wide = false;
    await open();
    expect(column("By squad").parentElement).not.toHaveClass("att-columns-wide");
  });

  it("lowestFirstOrder", async () => {
    await open();
    // Rowers lowest first; Nina has nothing counted so isn't listed. Squads highest first, an empty squad last.
    expect(names(column("By rower"))).toEqual(["Leo Park", "Ben Carter", "Tom Ashworth"]);
    expect(within(column("By rower")).getAllByText(/%$/).map((e) => e.textContent)).toEqual(["0%", "50%", "100%"]);
    expect(names(column("By squad"))).toEqual(["Senior women", "Novice men", "Empty"]);
    expect(within(column("By squad")).getAllByText(/%$|–$/).map((e) => e.textContent)).toEqual(["75%", "0%", "–"]);
    // A rower opens their page.
    expect(within(column("By rower")).getByRole("link", { name: /Leo Park/ })).toHaveAttribute("href", "/rowers/u-leo");
  });

  it("noTermAsksForDates", async () => {
    svc.loadTerms.mockResolvedValue([]);
    render(<MemoryRouter><AttendancePage clubId="c-1" now={now} /></MemoryRouter>);
    expect(await screen.findByText("Set this term’s dates with Edit dates, or choose 4 weeks or Custom.")).toBeInTheDocument();
    expect(screen.getByText("No term set for today")).toBeInTheDocument();
    expect(svc.loadClubPractices).not.toHaveBeenCalled();
  });

  it("showsLoadErrorWithDatabaseMessage", async () => {
    svc.loadTerms.mockRejectedValue(new Error("permission denied"));
    render(<MemoryRouter><AttendancePage clubId="c-1" now={now} /></MemoryRouter>);
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t load attendance. permission denied");
  });
});
