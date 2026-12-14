import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import type { ClubMember } from "../../rules/calendarTypes";
import { at, practice, water, workout } from "../../rules/testFixtures";
import type { MonthData } from "../calendarTypes";
import { SessionPanel } from "./SessionPanel";

const TODAY = at(2026, 12, 4);
const month = (o: Partial<MonthData> = {}): MonthData => ({
  weekStartsOn: "monday", from: at(2026, 11, 30), to: at(2027, 1, 4), practices: [], practiceAudiences: {}, responses: {},
  events: [], eventAudiences: {}, eventResponses: {}, waterSessions: [], waterBoats: {}, terms: [], workouts: [], squadNames: {}, ...o,
});
const m = (id: string, name: string, o: Partial<ClubMember> = {}): ClubMember => ({ id, displayName: name, side: null, gender: "M", category: "senior", ...o });
const show = (data: MonthData, id: string, members: ClubMember[], today = TODAY) =>
  render(<MemoryRouter><SessionPanel id={id} data={data} members={members} today={today} /></MemoryRouter>);

describe("SessionPanel", () => {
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

  it("hidesNotSetWhenNobodyIsInIt", () => {
    const p = practice(at(2026, 12, 6, 9));
    show(month({ practices: [p], practiceAudiences: { [p.id]: new Set(["a"]) } }), p.id, [m("a", "Ann")]);
    expect(screen.queryByRole("heading", { name: "Not set" })).not.toBeInTheDocument();
  });

  it("nobodyInvitedSaysSoWithNoRemind", () => {
    const p = practice(at(2026, 12, 6, 9));
    show(month({ practices: [p], practiceAudiences: { [p.id]: new Set() } }), p.id, [m("a", "Ann")]);
    expect(screen.getByText("Nobody is invited to this practice")).toBeInTheDocument();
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
    expect(screen.getByRole("link", { name: "Take the register" })).toHaveAttribute("href", `/calendar/register/${past.id}`);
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
    expect(screen.getByText("Available")).toBeInTheDocument();
    expect(screen.getByText("No answer")).toBeInTheDocument();
    unmount();
    show(month({ events: [{ ...ev, asksAvailability: false }] }), "e1", [m("a", "Ann")]);
    expect(screen.queryByRole("heading", { name: "Senior men" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Head" })).toBeInTheDocument();
  });

  it("listsBoatsOfAPracticeAndSaysNothingForAnUnknownId", () => {
    const p = practice(at(2026, 12, 6, 9));
    const ws = water(at(2026, 12, 6, 9), { practiceId: p.id });
    const data = month({ practices: [p], waterSessions: [ws], waterBoats: { [ws.id]: { boats: 1, rowers: 4, sent: 0 } }, waterBoatNames: { [ws.id]: ["Spirit of Cam"] } });
    const { container, unmount } = show(data, p.id, []);
    expect(screen.getByText("Spirit of Cam")).toBeInTheDocument();
    unmount();
    const r = show(data, "nope", []);
    expect(r.container).toBeEmptyDOMElement();
    void container;
  });
});
