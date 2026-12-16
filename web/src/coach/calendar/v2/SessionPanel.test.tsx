import { render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ClubMember } from "../../rules/calendarTypes";
import { at, practice, water, workout } from "../../rules/testFixtures";
import type { MonthData } from "../calendarTypes";
import { SessionPanel } from "./SessionPanel";

vi.mock("../../../lib/supabase", () => ({ getSupabase: () => ({}) }));
const boatsOfSessions = vi.fn();
vi.mock("../../boats/boatService", () => ({ boatsOfSessions: (...a: unknown[]) => boatsOfSessions(...a) }));
beforeEach(() => {
  boatsOfSessions.mockReset();
  boatsOfSessions.mockResolvedValue([]);
});

const TODAY = at(2026, 12, 4);
const month = (o: Partial<MonthData> = {}): MonthData => ({
  weekStartsOn: "monday", from: at(2026, 11, 30), to: at(2027, 1, 4), practices: [], practiceAudiences: {}, responses: {},
  events: [], eventAudiences: {}, eventResponses: {}, waterSessions: [], waterBoats: {}, terms: [], workouts: [], squadNames: {}, ...o,
});
const m = (id: string, name: string, o: Partial<ClubMember> = {}): ClubMember => ({ id, displayName: name, side: null, gender: "M", category: "senior", ...o });
const show = (data: MonthData, id: string, members: ClubMember[], today = TODAY) =>
  render(<MemoryRouter><SessionPanel onGone={() => {}} id={id} data={data} members={members} today={today} /></MemoryRouter>);

describe("SessionPanel", () => {
  it("aSessionWithNoNameIsCalledWhatItIs", () => {
    const p = practice(at(2026, 12, 6, 9), { title: null, activity: "water" });
    show(month({ practices: [p] }), p.id, []);
    expect(screen.getByRole("heading", { name: "Outing" })).toBeInTheDocument();
  });

  it("showsGroupColumnsWithMarksNamesCoxTagAndReason", () => {
    const p = practice(at(2026, 12, 6, 9), { title: "Erg" });
    const data = month({
      practices: [p], practiceAudiences: { [p.id]: new Set(["a", "b", "c"]) },
      responses: { [p.id]: [
        { practiceId: p.id, userId: "a", answer: "going", reason: null, checkedInAt: null },
        { practiceId: p.id, userId: "b", answer: "cant", reason: "exam", checkedInAt: null },
      ] },
    });
    show(data, p.id, [m("a", "Ann"), m("b", "Bea", { gender: "F" }), m("c", "Cox", { side: "cox", gender: null })]);
    expect(screen.getByRole("heading", { name: "Erg" })).toBeInTheDocument();
    for (const g of ["Senior men", "Senior women", "Novice men", "Novice women", "Not set"]) expect(screen.getByRole("heading", { name: g })).toBeInTheDocument();
    const sm = screen.getByRole("heading", { name: "Senior men" }).closest("section")!;
    expect(within(sm).getByText("Available")).toBeInTheDocument();
    expect(within(sm).getByText("Ann")).toBeInTheDocument();
    const sw = screen.getByRole("heading", { name: "Senior women" }).closest("section")!;
    expect(within(sw).getByText("Can’t")).toBeInTheDocument();
    expect(within(sw).getByText("exam")).toBeInTheDocument();
    const ns = screen.getByRole("heading", { name: "Not set" }).closest("section")!;
    expect(within(ns).getByText("No answer")).toBeInTheDocument();
    expect(within(ns).getByText("COX")).toBeInTheDocument();
  });

  it("remindNeverGreetsAnInvitedPersonWithNoMemberRecordButStillCountsThem", () => {
    const p = practice(at(2026, 12, 6, 9));
    show(month({ practices: [p], practiceAudiences: { [p.id]: new Set(["a", "ghost"]) } }), p.id, [m("a", "Ann Archer")]);
    const link = screen.getByRole("link", { name: "Remind the 2" });
    const text = decodeURIComponent((link.getAttribute("href") ?? "").split("text=")[1]);
    expect(text).toContain("Ann");
    expect(text).not.toContain("Unknown");
  });

  it("aLandSessionShowsItsDayAsAWordedLabelNotRawIso", () => {
    const w = workout("07:00", "2026-12-04");
    show(month({ workouts: [w] }), w.id, []);
    expect(screen.getByText(/Fri 4 Dec · /)).toBeInTheDocument();
    expect(screen.queryByText(/2026-12-04/)).not.toBeInTheDocument();
  });

  it("showsThePracticesPropertiesAsLabelAndValueRows", () => {
    const p = practice(at(2026, 12, 6, 9), { title: "Erg", place: "Boathouse", squadIds: ["s1"] });
    show(month({ practices: [p], squadNames: { s1: "Seniors" } }), p.id, []);
    const props = document.querySelector(".sp-props") as HTMLElement;
    const row = (label: string) => within(props).getByText(label).closest(".sp-prop") as HTMLElement;
    expect(within(row("Place")).getByText("Boathouse")).toBeInTheDocument();
    expect(within(row("Squad")).getByText("Seniors")).toBeInTheDocument();
    expect(screen.getByText(/Sun 6 Dec · /)).not.toHaveTextContent("Boathouse");
  });

  it("anOutingShowsWhereToMeetAndItsPlanAndCanBeCrewed", () => {
    const p = practice(at(2026, 12, 6, 9), { id: "p-1", title: "Steady", activity: "water" });
    const w = water(at(2026, 12, 6, 9), { id: "ws-1", practiceId: "p-1", meetAt: "Boat bay, 08:45", plan: "3 × 2km" });
    show(month({ practices: [p], waterSessions: [w] }), p.id, []);
    expect(screen.getByText("Boat bay, 08:45")).toBeInTheDocument();
    expect(screen.getByText("3 × 2km")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Crew boats" })).toHaveAttribute("href", "/session/p-1?tab=boats");
  });

  it("anErgSessionThatAsksOpensItsResultsAndIsEditedAsAnErgSession", () => {
    const p = practice(at(2026, 12, 6, 9), { id: "p-1", title: "Steady", activity: "erg" });
    const w = { ...workout("09:00", "2026-12-06"), id: "w-1", practiceId: "p-1" };
    show(month({ practices: [p], workouts: [w] }), p.id, []);
    expect(screen.getByRole("link", { name: /^Erg session/ })).toHaveAttribute("href", "/session/p-1?tab=results");
    expect(screen.getByRole("link", { name: "Edit" })).toHaveAttribute("href", expect.stringMatching(/^\/calendar\/erg\/w-1\?day=/));
  });

  it("aCancelledPracticeSaysSoInItsStatusRow", () => {
    const p = practice(at(2026, 12, 6, 9), { cancelled: true });
    show(month({ practices: [p] }), p.id, []);
    const row = within(document.querySelector(".sp-props") as HTMLElement).getByText("Status").closest(".sp-prop") as HTMLElement;
    expect(within(row).getByText("Cancelled")).toBeInTheDocument();
  });

  it("hidesNotSetWhenNobodyIsInIt", () => {
    const p = practice(at(2026, 12, 6, 9));
    show(month({ practices: [p], practiceAudiences: { [p.id]: new Set(["a"]) } }), p.id, [m("a", "Ann")]);
    expect(screen.queryByRole("heading", { name: "Not set" })).not.toBeInTheDocument();
  });

  it("nobodyInvitedSaysSoWithNoRemind", () => {
    const p = practice(at(2026, 12, 6, 9));
    show(month({ practices: [p], practiceAudiences: { [p.id]: new Set() } }), p.id, [m("a", "Ann")]);
    expect(screen.getByText("Nobody is invited to this session.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Remind/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Senior men" })).not.toBeInTheDocument();
  });

  it("twoUnansweredOffersRemindTheTwoWithAWhatsAppLink", () => {
    const p = practice(at(2026, 12, 6, 9));
    show(month({ practices: [p], practiceAudiences: { [p.id]: new Set(["a", "b", "c"]) },
      responses: { [p.id]: [{ practiceId: p.id, userId: "c", answer: "going", reason: null, checkedInAt: null }] } }), p.id,
    [m("a", "Ann Lee"), m("b", "Bo Kay"), m("c", "Cy")]);
    expect(screen.getByText("2 not answered")).toBeInTheDocument();
    const link = screen.getByRole("link", { name: "Remind the 2" });
    expect(link.getAttribute("href")).toContain("https://wa.me/?text=");
    expect(decodeURIComponent(link.getAttribute("href")!)).toContain("Ann and Bo");
  });

  it("everyoneAnsweredHasNoRemind", () => {
    const p = practice(at(2026, 12, 6, 9));
    show(month({ practices: [p], practiceAudiences: { [p.id]: new Set(["a"]) },
      responses: { [p.id]: [{ practiceId: p.id, userId: "a", answer: "going", reason: null, checkedInAt: null }] } }), p.id, [m("a", "Ann")]);
    expect(screen.queryByRole("link", { name: /Remind/ })).not.toBeInTheDocument();
  });

  it("offersEditAndTheRegisterOnlyOnceTheDayIsTodayOrPast", () => {
    const future = practice(at(2026, 12, 6, 9));
    const past = practice(at(2026, 12, 3, 9));
    const data = month({ practices: [future, past] });
    show(data, future.id, []);
    expect(screen.getByRole("link", { name: "Edit" })).toHaveAttribute("href", expect.stringContaining(`/calendar/practice/${future.id}`));
    expect(screen.queryByRole("link", { name: "Take the register" })).not.toBeInTheDocument();
  });

  it("aPastPracticeOffersTheRegister", () => {
    const past = practice(at(2026, 12, 3, 9));
    show(month({ practices: [past] }), past.id, []);
    expect(screen.getByRole("link", { name: "Take the register" })).toHaveAttribute("href", `/session/${past.id}?tab=register`);
  });

  it("landAndWaterSessionsShowTitleTimeAndEditWithNoGroupColumns", () => {
    const w = workout("07:00", "2026-12-04");
    const ws = water(at(2026, 12, 4, 8), { title: "Row" });
    const data = month({ workouts: [w], waterSessions: [ws] });
    for (const id of [w.id, ws.id]) {
      const { unmount } = show(data, id, [m("a", "Ann")]);
      expect(screen.getByRole("link", { name: "Edit" })).toBeInTheDocument();
      expect(screen.queryByRole("heading", { name: "Senior men" })).not.toBeInTheDocument();
      expect(screen.queryByText(/not answered/)).not.toBeInTheDocument();
      unmount();
    }
  });

  it("anEventThatAsksUsesCanComeAndOneThatDoesNotHasNoColumns", () => {
    const ev = { id: "e1", clubId: "c", kind: "race" as const, name: "Head", firstDay: "2026-12-06", lastDay: "2026-12-06", place: null, note: null, asksAvailability: true, squadIds: [] };
    const asks = month({ events: [ev], eventAudiences: { e1: new Set(["a", "b"]) }, eventResponses: { e1: [{ eventId: "e1", userId: "a", canCome: true, reason: null }] } });
    const { unmount } = show(asks, "e1", [m("a", "Ann"), m("b", "Bo")]);
    expect(screen.getByRole("heading", { name: /^Can race ?1$/ })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /^Can’t race ?0$/ })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /^No answer yet ?1$/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Crew boats" })).toHaveAttribute("href", "/calendar/event/e1#boats");
    expect(decodeURIComponent(screen.getByRole("link", { name: "Remind the 1" }).getAttribute("href") ?? ""))
      .toContain("Hi Bo, can you say if you can race at Head on Sun 6 Dec? rowingpals.com/go");
    unmount();
    show(month({ events: [{ ...ev, asksAvailability: false }] }), "e1", [m("a", "Ann")]);
    expect(screen.queryByRole("heading", { name: "Senior men" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Head" })).toBeInTheDocument();
  });

  it("showsEachBoatWithItsCrewInSeatOrderAndNoCrewYetForAnEmptyOne", async () => {
    const p = practice(at(2026, 12, 6, 9));
    const ws = water(at(2026, 12, 6, 9), { practiceId: p.id });
    const data = month({ practices: [p], waterSessions: [ws], waterBoats: { [ws.id]: { boats: 2, rowers: 3, sent: 0 } } });
    boatsOfSessions.mockResolvedValue([
      { id: "b1", sessionId: ws.id, position: 0, name: "Spirit", boatType: "4+", seats: [{ seat: 0, userId: "c" }, { seat: 1, userId: "a" }, { seat: 4, userId: "b" }] },
      { id: "b2", sessionId: ws.id, position: 1, name: "Empty", boatType: "2x", seats: [] },
    ]);
    show(data, p.id, [m("a", "Ann"), m("b", "Bea"), m("c", "Cox")]);
    const boat = (await screen.findByRole("heading", { name: "Spirit" })).closest("div")!;
    expect(boatsOfSessions).toHaveBeenCalledWith(expect.anything(), [ws.id]);
    const rows = within(boat).getAllByRole("listitem").map((li) => li.textContent);
    expect(rows).toEqual(["BowAnn", "StrokeBea", "CoxCox"]);
    const empty = screen.getByRole("heading", { name: "Empty" }).closest("div")!;
    expect(within(empty).getByText("No crew yet.")).toBeInTheDocument();
  });

  it("aFailedBoatLoadShowsTheLoadErrorLine", async () => {
    const p = practice(at(2026, 12, 6, 9));
    const ws = water(at(2026, 12, 6, 9), { practiceId: p.id });
    boatsOfSessions.mockRejectedValue(new Error("offline"));
    show(month({ practices: [p], waterSessions: [ws] }), p.id, []);
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t load the boats. offline");
  });

  it("loadsCrewsOnlyWhenTheSessionHasBoatsAndUnknownIdsSaySo", async () => {
    const p = practice(at(2026, 12, 6, 9));
    show(month({ practices: [p], practiceAudiences: { [p.id]: new Set(["ghost"]) } }), p.id, []);
    await waitFor(() => expect(screen.getByText("Unknown rower")).toBeInTheDocument());
    expect(boatsOfSessions).not.toHaveBeenCalled();
    expect(screen.getByText("1 not answered")).toBeInTheDocument();
  });

  it("anEventShowsItsDatesInTheCalendarsFormat", () => {
    const ev = { id: "e1", clubId: "c", kind: "race" as const, name: "Head", firstDay: "2026-12-06", lastDay: "2026-12-07", place: null, note: null, asksAvailability: false, squadIds: [] };
    show(month({ events: [ev] }), "e1", []);
    expect(screen.getByText(/Sun 6 Dec/)).toBeInTheDocument();
    expect(screen.queryByText(/2026-12-06/)).not.toBeInTheDocument();
  });

  it("saysNothingForAnUnknownId", () => {
    const r = show(month(), "nope", []);
    expect(r.container).toBeEmptyDOMElement();
  });
});
