import { describe, expect, it, vi } from "vitest";
vi.mock("./calendarService", () => ({}));
import type { Practice } from "@web/coach/rules/calendarTypes";
import type { CalendarData, WaterItem } from "./calendarService";
import { chipsFor, noteFor, onDay, stillToAnswer, waterIn } from "./month";

const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute);
const practice = (id: string, day: number, hour: number): Practice => ({
  id, clubId: "c", seriesId: null, startsAt: at(day, hour), endsAt: at(day, hour + 2), title: null, place: null, remind: true, cancelled: false, createdBy: null, squadIds: [], kind: "practice", plan: [], rounds: 1,
});
const water = (id: string, practiceId: string | null, day: number): WaterItem => ({
  session: { id, clubId: "c", practiceId, eventId: null, title: "Outing", startsAt: at(day, 7), endsAt: at(day, 9), meetAt: null, plan: null, createdBy: null }, mine: null, mySeat: null, boatCount: 2, others: [],
});
const data = (values: Partial<CalendarData>): CalendarData => ({
  viewer: {} as CalendarData["viewer"], startsOn: "monday", from: at(1, 0), to: at(31, 0), practices: [], workouts: [], events: [], water: [], answers: {}, marks: {}, ...values,
});
const now = at(23, 12); // a Wednesday

describe("the rower's Calendar", () => {
  it("shows a workout set inside a practice, and boats planned for it, once", () => {
    const morning = practice("p", 24, 6);
    const all = data({ practices: [morning], water: [water("w1", "p", 24), water("w2", null, 24)], workouts: [{ id: "a", title: "UT2", workoutDate: "2026-12-24", startTime: "06:30" }, { id: "b", title: "Core", workoutDate: "2026-12-24", startTime: null }] });
    const day = onDay(all, at(24, 0));
    expect(day.workouts.map((w) => w.id)).toEqual(["b"]);
    expect(day.water.map((w) => w.session.id)).toEqual(["w2"]);
    expect(day.count).toBe(3);
    expect(waterIn(all, morning).map((w) => w.session.id)).toEqual(["w1"]);
  });
  it("puts a race first, and the coach's mark over the answer", () => {
    const all = data({
      practices: [practice("p", 22, 18), practice("q", 22, 6)], marks: { p: "absent" },
      events: [{ id: "r", clubId: "c", kind: "race", name: "Head", firstDay: "2026-12-22", lastDay: "2026-12-22", place: null, note: null, asksAvailability: true, squadIds: [] }],
    });
    const chips = chipsFor(onDay(all, at(22, 0)), { p: { answer: "going", reason: null } }, all, at(22, 0), now);
    expect(chips.map((chip) => [chip.time, chip.mark.type])).toEqual([[null, "none"], ["06:00", "none"], ["18:00", "missed"]]);
  });
  it("asks only about this week and next, from now on", () => {
    const all = data({ practices: [practice("gone", 22, 6), practice("a", 24, 6), practice("b", 31, 6), practice("later", 37, 6)] });
    const asked = stillToAnswer(all, { a: { answer: "cant", reason: null } }, now);
    expect([asked.total, asked.answered, asked.rest.map((p) => p.id)]).toEqual([2, 1, ["b"]]);
  });
  it("drops a note when the answer changes", () => {
    expect(noteFor({ answer: "cant", reason: "Exam" }, "cant")).toBe("Exam");
    expect(noteFor({ answer: "cant", reason: "Exam" }, "going")).toBeNull();
  });
});
