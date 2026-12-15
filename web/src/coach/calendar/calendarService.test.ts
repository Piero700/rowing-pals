import type { SupabaseClient } from "@supabase/supabase-js";
import { vi } from "vitest";
import {
  PlanNotSavedError, cancelPractice, loadClubPractices, loadMarksFor, loadTerms, loadWeekStart, createPractice, deleteEvent, deleteTerm, lastInSeries, loadMembers, loadAvailabilityWeek, loadMonth, loadPractice, loadSquads, loadNextWeek, saveEvent,
  savePracticeWithPlan, saveTerm, setMarks, setPracticePlan, setWeekStart, saveOutingSeries, updatePractice,
} from "./calendarService";
import type { PracticeDraft } from "./calendarTypes";

type Result = { data: unknown; error: unknown };
type Row = Record<string, unknown>;

/** A query builder that stands in for the client's: every filter returns itself, a range or single resolves. */
class Query implements PromiseLike<Result> {
  readonly calls: Array<[string, unknown[]]> = [];
  constructor(private readonly rows: Row[] | ((q: Query) => Result), readonly tableName = "") {}
  private note(name: string, args: unknown[]) { this.calls.push([name, args]); return this; }
  select(...a: unknown[]) { return this.note("select", a); }
  eq(...a: unknown[]) { return this.note("eq", a); }
  gte(...a: unknown[]) { return this.note("gte", a); }
  lt(...a: unknown[]) { return this.note("lt", a); }
  lte(...a: unknown[]) { return this.note("lte", a); }
  in(...a: unknown[]) { return this.note("in", a); }
  order(...a: unknown[]) { return this.note("order", a); }
  limit(...a: unknown[]) { return this.note("limit", a); }
  private result(): Result {
    return typeof this.rows === "function" ? this.rows(this) : { data: this.rows, error: null };
  }
  range(from: number, to: number): Promise<Result> {
    this.note("range", [from, to]);
    const r = this.result();
    return Promise.resolve(Array.isArray(r.data) ? { data: (r.data as Row[]).slice(from, to + 1), error: r.error } : r);
  }
  single(): Promise<Result> {
    const r = this.result();
    return Promise.resolve(Array.isArray(r.data) ? { data: (r.data as Row[])[0] ?? null, error: r.error } : r);
  }
  maybeSingle(): Promise<Result> { return this.single(); }
  then<A, B>(ok?: ((v: Result) => A | PromiseLike<A>) | null, no?: ((e: unknown) => B | PromiseLike<B>) | null) {
    return Promise.resolve(this.result()).then(ok, no);
  }
}

interface Fake {
  client: SupabaseClient;
  rpc: ReturnType<typeof vi.fn>;
  queries: Query[];
}

function fake(tables: Record<string, Row[] | ((q: Query) => Result)>, rpcs: Record<string, Row[] | Result | ((p: unknown) => Row[] | Result)> = {}): Fake {
  const queries: Query[] = [];
  const rpc = vi.fn((name: string, params: unknown) => {
    const given = rpcs[name];
    const value = typeof given === "function" ? given(params) : given;
    const result: Result = value === undefined ? { data: null, error: null }
      : Array.isArray(value) ? { data: value, error: null } : (value as Result);
    return new Query(() => result, name);
  });
  const client = {
    from: (name: string) => {
      const q = new Query(tables[name] ?? [], name);
      queries.push(q);
      return q;
    },
    rpc,
  } as unknown as SupabaseClient;
  return { client, rpc, queries };
}

const draft = (o: Partial<PracticeDraft> = {}): PracticeDraft => ({
  title: "  Water  ", place: " ", startsAt: new Date(2026, 9, 20, 6, 30), endsAt: new Date(2026, 9, 20, 8, 0),
  squadIds: ["s-1"], repeatUntil: null, remind: true, kind: "practice", ...o,
});

const db = (message: string) => ({ message });

describe("writes", () => {
  it("seriesSendsTimeZone", async () => {
    const f = fake({}, { create_practice: { data: "p-1", error: null } });
    const id = await createPractice(f.client, draft({ repeatUntil: new Date(2026, 11, 15) }));
    expect(id).toBe("p-1");
    // 06:30 on 20 Oct 2026 is 05:30 UTC (BST); the iPhone's formatter has no milliseconds.
    expect(f.rpc).toHaveBeenCalledWith("create_practice", {
      p_title: "Water", p_place: null, p_starts_at: "2026-10-20T05:30:00Z", p_ends_at: "2026-10-20T07:00:00Z",
      p_squads: ["s-1"], p_repeat_until: "2026-12-15", p_remind: true, p_time_zone: "Europe/London",
    });
  });

  it("oneOffSendsNoRepeat", async () => {
    const f = fake({}, { create_practice: { data: "p-1", error: null } });
    await createPractice(f.client, draft());
    expect(f.rpc.mock.calls[0][1]).toMatchObject({ p_repeat_until: null });
  });

  it("createThrowsTheDatabaseMessage", async () => {
    const f = fake({}, { create_practice: { data: null, error: db("Pick at least one day.") } });
    const err = await createPractice(f.client, draft()).catch((e) => e);
    expect(err).toBeInstanceOf(Error);
    expect(err.message).toBe("Pick at least one day.");
  });

  it("updateSendsWhatTheIPhoneSends", async () => {
    const f = fake({});
    await updatePractice(f.client, "p-1", true, draft());
    expect(f.rpc).toHaveBeenCalledWith("update_practice", {
      p_practice: "p-1", p_rest_of_series: true, p_title: "Water", p_place: null,
      p_starts_at: "2026-10-20T05:30:00Z", p_ends_at: "2026-10-20T07:00:00Z", p_squads: ["s-1"],
      p_remind: true, p_time_zone: "Europe/London",
    });
  });

  it("cancelSendsTheSeriesFlag", async () => {
    const f = fake({});
    await cancelPractice(f.client, "p-1", false);
    expect(f.rpc).toHaveBeenCalledWith("cancel_practice", { p_practice: "p-1", p_rest_of_series: false });
  });

  it("planIsSentFlatWithoutEmptyFields", async () => {
    const f = fake({});
    await setPracticePlan(f.client, "p-1", true, "mixed", [
      { type: "exercise", name: "Squat", sets: 3, reps: 8, unit: "reps", load: { kind: "kg", value: 40 }, note: null },
      { type: "exercise", name: "Plank", sets: 2, reps: 45, unit: "seconds", load: { kind: "bodyweight", value: null }, note: "Hold" },
      { type: "erg", measure: "distance", value: 2000, rate: null, note: null },
    ], 2);
    expect(f.rpc).toHaveBeenCalledWith("set_practice_plan", {
      p_practice: "p-1", p_rest_of_series: true, p_kind: "mixed", p_rounds: 2,
      p_plan: [
        { type: "exercise", name: "Squat", sets: 3, reps: 8, unit: "reps", load: { kind: "kg", value: 40 } },
        { type: "exercise", name: "Plank", sets: 2, reps: 45, unit: "seconds", load: { kind: "bodyweight" }, note: "Hold" },
        { type: "erg", measure: "distance", value: 2000 },
      ],
    });
  });

  it("planFailureKeepsPracticeId", async () => {
    const f = fake({}, { create_practice: { data: "p-9", error: null }, set_practice_plan: { data: null, error: db("A plan can have up to 30 items.") } });
    const err = await savePracticeWithPlan(f.client, null, false, draft({ kind: "weights" }), [], 1).catch((e) => e);
    expect(err).toBeInstanceOf(PlanNotSavedError);
    expect(err.practiceId).toBe("p-9");
    expect(err.message).toBe("A plan can have up to 30 items.");
  });

  it("planFailureOnEditKeepsTheEditedId", async () => {
    const f = fake({}, { set_practice_plan: { data: null, error: db("nope") } });
    const err = await savePracticeWithPlan(f.client, "p-3", true, draft({ kind: "mixed" }), [], 1).catch((e) => e);
    expect(err).toBeInstanceOf(PlanNotSavedError);
    expect(err.practiceId).toBe("p-3");
  });

  it("newWeightsSessionGivesTheWholeSeriesThePlan", async () => {
    const f = fake({}, { create_practice: { data: "p-1", error: null } });
    expect(await savePracticeWithPlan(f.client, null, false, draft({ kind: "weights" }), [], 1)).toBe("p-1");
    expect(f.rpc.mock.calls.map((c) => c[0])).toEqual(["create_practice", "set_practice_plan"]);
    expect(f.rpc.mock.calls[1][1]).toMatchObject({ p_practice: "p-1", p_rest_of_series: true, p_kind: "weights" });
  });

  it("editedPracticeKeepsTheChosenScope", async () => {
    const f = fake({});
    expect(await savePracticeWithPlan(f.client, "p-2", false, draft({ kind: "mixed" }), [], 3)).toBe("p-2");
    expect(f.rpc.mock.calls.map((c) => c[0])).toEqual(["update_practice", "set_practice_plan"]);
    expect(f.rpc.mock.calls[1][1]).toMatchObject({ p_practice: "p-2", p_rest_of_series: false, p_rounds: 3 });
  });

  it("ordinaryPracticeSendsNoPlan", async () => {
    const f = fake({}, { create_practice: { data: "p-1", error: null } });
    await savePracticeWithPlan(f.client, null, false, draft(), [], 1);
    expect(f.rpc.mock.calls.map((c) => c[0])).toEqual(["create_practice"]);
  });

  it("setMarksSendsOnlyChanges", async () => {
    const f = fake({});
    await setMarks(f.client, "p-1", { a: "present", b: null, c: "late" }, { a: "present", b: "absent", c: null });
    expect(f.rpc).toHaveBeenCalledWith("set_attendance_marks", {
      p_practice: "p-1", p_marks: [{ user_id: "b", mark: null }, { user_id: "c", mark: "late" }],
    });
  });

  it("setMarksWithNothingChangedSendsNothing", async () => {
    const f = fake({});
    await setMarks(f.client, "p-1", { a: "present" }, { a: "present" });
    expect(f.rpc).not.toHaveBeenCalled();
  });

  it("setMarksWithoutAnOriginalSendsEveryMark", async () => {
    const f = fake({});
    await setMarks(f.client, "p-1", { a: "excused" });
    expect(f.rpc).toHaveBeenCalledWith("set_attendance_marks", { p_practice: "p-1", p_marks: [{ user_id: "a", mark: "excused" }] });
  });

  it("termsUseLocalDays", async () => {
    const f = fake({}, { save_club_term: { data: "t-1", error: null } });
    expect(await saveTerm(f.client, null, "  Michaelmas ", new Date(2026, 9, 5), new Date(2026, 11, 11))).toBe("t-1");
    expect(f.rpc).toHaveBeenCalledWith("save_club_term", { p_term: null, p_name: "Michaelmas", p_starts_on: "2026-10-05", p_ends_on: "2026-12-11" });
    await deleteTerm(f.client, "t-1");
    expect(f.rpc).toHaveBeenLastCalledWith("delete_club_term", { p_term: "t-1" });
  });

  const event = (o = {}) => ({
    kind: "race" as const, name: " Head ", firstDay: new Date(2026, 10, 7), lastDay: new Date(2026, 10, 6),
    place: "", note: " Bring kit ", asksAvailability: true, squadIds: [], ...o,
  });

  it("newEventOmitsEventIdAndNeverEndsBeforeItStarts", async () => {
    const f = fake({}, { create_event: { data: "e-1", error: null } });
    expect(await saveEvent(f.client, null, event())).toBe("e-1");
    const [name, params] = f.rpc.mock.calls[0];
    expect(name).toBe("create_event");
    expect(params).toEqual({
      p_kind: "race", p_name: "Head", p_first_day: "2026-11-07", p_last_day: "2026-11-07", p_place: null,
      p_note: "Bring kit", p_asks_availability: true, p_squads: [],
    });
    expect(params).not.toHaveProperty("p_event");
  });

  it("editedEventSendsItsIdAndReturnsIt", async () => {
    const f = fake({});
    expect(await saveEvent(f.client, "e-2", event())).toBe("e-2");
    expect(f.rpc).toHaveBeenCalledWith("update_event", expect.objectContaining({ p_event: "e-2" }));
    await deleteEvent(f.client, "e-2");
    expect(f.rpc).toHaveBeenLastCalledWith("delete_event", { p_event: "e-2" });
  });

  it("weekStartSendsTheDay", async () => {
    const f = fake({});
    await setWeekStart(f.client, "sunday");
    expect(f.rpc).toHaveBeenCalledWith("set_club_week_start", { p_day: "sunday" });
  });
});

describe("reads", () => {
  const practiceRow = (i: number, o: Row = {}): Row => ({
    id: `p-${i}`, club_id: "c-1", series_id: null, starts_at: "2026-12-02T06:30:00+00:00", ends_at: "2026-12-02T08:00:00+00:00",
    title: "Water", place: null, remind: true, cancelled: false, created_by: null, practice_squads: [{ squad_id: "s-1" }], ...o,
  });

  it("monthReadsArePaged", async () => {
    const rows = Array.from({ length: 1500 }, (_, i) => practiceRow(i));
    const f = fake({ practices: rows, clubs: [{ week_starts_on: "monday" }] });
    const month = await loadMonth(f.client, "c-1", new Date(2026, 11, 1));
    expect(month.practices).toHaveLength(1500);
    const ranges = f.queries.filter((q) => q.tableName === "practices").flatMap((q) => q.calls).filter(([n]) => n === "range").map(([, a]) => a);
    expect(ranges).toEqual([[0, 999], [1000, 1999]]);
  });

  it("monthAsksForEveryDayItShows", async () => {
    const f = fake({ clubs: [{ week_starts_on: "monday" }] });
    const month = await loadMonth(f.client, "c-1", new Date(2026, 11, 1));
    // December 2026 starts on a Tuesday and ends on a Thursday: Mon 30 Nov to Sun 3 Jan.
    expect(month.from).toEqual(new Date(2026, 10, 30));
    expect(month.to).toEqual(new Date(2027, 0, 4));
    const q = f.queries.find((x) => x.tableName === "practices")!;
    expect(q.calls).toContainEqual(["eq", ["club_id", "c-1"]]);
    expect(q.calls).toContainEqual(["gte", ["starts_at", new Date(2026, 10, 30).toISOString()]]);
    expect(q.calls).toContainEqual(["lt", ["starts_at", new Date(2027, 0, 4).toISOString()]]);
    expect(month.weekStartsOn).toBe("monday");
  });

  it("sundayClubsWeeksStartOnSunday", async () => {
    const f = fake({ clubs: [{ week_starts_on: "sunday" }] });
    const month = await loadMonth(f.client, "c-1", new Date(2026, 11, 1));
    expect(month.weekStartsOn).toBe("sunday");
    expect(month.from).toEqual(new Date(2026, 10, 29));
  });

  it("clubWithoutTheColumnStartsOnMonday", async () => {
    const f = fake({ clubs: () => ({ data: null, error: db("column does not exist") }) });
    expect((await loadMonth(f.client, "c-1", new Date(2026, 11, 1))).weekStartsOn).toBe("monday");
  });

  it("practicesAreDecodedLikeThePhone", async () => {
    const f = fake({
      clubs: [{ week_starts_on: "monday" }],
      practices: [
        practiceRow(1, { kind: "weights", rounds: 0, plan: [{ type: "exercise", name: "Squat", sets: 3, reps: 8 }, { type: "new" }] }),
        practiceRow(2, { remind: undefined, cancelled: undefined, practice_squads: undefined, title: null }),
      ],
    });
    const [a, b] = (await loadMonth(f.client, "c-1", new Date(2026, 11, 1))).practices;
    expect(a.startsAt).toEqual(new Date("2026-12-02T06:30:00+00:00"));
    expect(a.kind).toBe("weights");
    expect(a.rounds).toBe(1);
    expect(a.plan).toHaveLength(1);
    expect(a.squadIds).toEqual(["s-1"]);
    expect(b.remind).toBe(true);
    expect(b.cancelled).toBe(false);
    expect(b.squadIds).toEqual([]);
    expect(b.title).toBeNull();
  });

  it("audiencesAndAnswersAreGroupedByPractice", async () => {
    const f = fake(
      {
        clubs: [{ week_starts_on: "monday" }],
        practices: [practiceRow(1), practiceRow(2)],
        attendance_responses: [
          { practice_id: "p-1", user_id: "u-1", answer: "going", reason: null, checked_in_at: "2026-12-02T06:25:00+00:00" },
          { practice_id: "p-1", user_id: "u-2", answer: "cant", reason: "Exam", checked_in_at: null },
          { practice_id: "p-2", user_id: "u-1", answer: null, reason: null, checked_in_at: null },
        ],
      },
      { practice_audiences: [{ practice_id: "p-1", user_id: "u-1" }, { practice_id: "p-1", user_id: "u-2" }, { practice_id: "p-2", user_id: "u-1" }] },
    );
    const month = await loadMonth(f.client, "c-1", new Date(2026, 11, 1));
    expect(f.rpc).toHaveBeenCalledWith("practice_audiences", { p_practices: ["p-1", "p-2"] });
    expect(month.practiceAudiences["p-1"]).toEqual(new Set(["u-1", "u-2"]));
    expect(month.practiceAudiences["p-2"]).toEqual(new Set(["u-1"]));
    expect(month.responses["p-1"]).toEqual([
      { practiceId: "p-1", userId: "u-1", answer: "going", reason: null, checkedInAt: new Date("2026-12-02T06:25:00+00:00") },
      { practiceId: "p-1", userId: "u-2", answer: "cant", reason: "Exam", checkedInAt: null },
    ]);
    expect(month.responses["p-2"][0].answer).toBeNull();
  });

  it("noPracticesAsksForNoAudiencesOrAnswers", async () => {
    const f = fake({ clubs: [{ week_starts_on: "monday" }] });
    await loadMonth(f.client, "c-1", new Date(2026, 11, 1));
    expect(f.rpc).not.toHaveBeenCalledWith("practice_audiences", expect.anything());
    expect(f.queries.some((q) => q.tableName === "attendance_responses")).toBe(false);
  });

  it("audiencesPastOneThousandRowsAreAllRead", async () => {
    const audience = Array.from({ length: 2300 }, (_, i) => ({ practice_id: "p-1", user_id: `u-${i}` }));
    const f = fake({ clubs: [{ week_starts_on: "monday" }], practices: [practiceRow(1)] }, { practice_audiences: audience });
    const month = await loadMonth(f.client, "c-1", new Date(2026, 11, 1));
    expect(month.practiceAudiences["p-1"].size).toBe(2300);
  });

  it("eventsComeWithAudiencesAndAnswers", async () => {
    const f = fake(
      {
        clubs: [{ week_starts_on: "monday" }],
        club_events: [{
          id: "e-1", club_id: "c-1", kind: "race", name: "Head", first_day: "2026-12-05", last_day: "2026-12-06",
          place: "Putney", note: null, asks_availability: false, event_squads: [{ squad_id: "s-2" }],
        }],
        event_responses: [
          { event_id: "e-1", user_id: "u-1", answer: "yes", reason: null },
          { event_id: "e-1", user_id: "u-2", answer: "no", reason: "Ill" },
        ],
      },
      { event_audiences: [{ event_id: "e-1", user_id: "u-1" }, { event_id: "e-1", user_id: "u-2" }] },
    );
    const month = await loadMonth(f.client, "c-1", new Date(2026, 11, 1));
    expect(month.events).toEqual([{
      id: "e-1", clubId: "c-1", kind: "race", name: "Head", firstDay: "2026-12-05", lastDay: "2026-12-06",
      place: "Putney", note: null, asksAvailability: false, squadIds: ["s-2"],
    }]);
    expect(month.eventAudiences["e-1"]).toEqual(new Set(["u-1", "u-2"]));
    expect(month.eventResponses["e-1"]).toEqual([
      { eventId: "e-1", userId: "u-1", canCome: true, reason: null },
      { eventId: "e-1", userId: "u-2", canCome: false, reason: "Ill" },
    ]);
    const q = f.queries.find((x) => x.tableName === "club_events")!;
    expect(q.calls).toContainEqual(["gte", ["last_day", "2026-11-30"]]);
  });

  it("waterSessionsCountBoatsRowersAndSent", async () => {
    const f = fake({
      clubs: [{ week_starts_on: "monday" }],
      water_sessions: [
        { id: "w-1", club_id: "c-1", practice_id: "p-1", event_id: null, title: "Water", starts_at: "2026-12-02T06:30:00+00:00", ends_at: "2026-12-02T08:30:00+00:00", meet_at: null, plan: null, created_by: null },
        { id: "w-2", club_id: "c-1", practice_id: null, event_id: null, title: "Empty", starts_at: "2026-12-03T06:30:00+00:00" },
      ],
      session_boats: [
        { id: "b-1", session_id: "w-1", sent_at: "2026-12-01T10:00:00+00:00", session_boat_seats: [{ user_id: "u-1" }, { user_id: "u-2" }] },
        { id: "b-2", session_id: "w-1", sent_at: null, session_boat_seats: [{ user_id: "u-2" }, { user_id: "u-3" }] },
      ],
    });
    const month = await loadMonth(f.client, "c-1", new Date(2026, 11, 1));
    expect(month.waterSessions.map((w) => w.id)).toEqual(["w-1", "w-2"]);
    // A session with no end time lasts two hours, as on the iPhone.
    expect(month.waterSessions[1].endsAt).toEqual(new Date("2026-12-03T08:30:00+00:00"));
    expect(month.waterBoats).toEqual({ "w-1": { boats: 2, rowers: 3, sent: 1 } });
  });

  it("waterFailureNeverStopsTheCalendar", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const f = fake({ clubs: [{ week_starts_on: "monday" }], water_sessions: () => ({ data: null, error: db("relation does not exist") }) });
    const month = await loadMonth(f.client, "c-1", new Date(2026, 11, 1));
    expect(month.waterSessions).toEqual([]);
    expect(month.waterBoats).toEqual({});
  });

  it("boatFailureKeepsTheSessions", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const f = fake({
      clubs: [{ week_starts_on: "monday" }],
      water_sessions: [{ id: "w-1", club_id: "c-1", title: "Water", starts_at: "2026-12-02T06:30:00+00:00" }],
      session_boats: () => ({ data: null, error: db("relation does not exist") }),
    });
    const month = await loadMonth(f.client, "c-1", new Date(2026, 11, 1));
    expect(month.waterSessions.map((w) => w.id)).toEqual(["w-1"]);
    expect(month.waterBoats).toEqual({});
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it("termsAreRead", async () => {
    const f = fake({ clubs: [{ week_starts_on: "monday" }], club_terms: [{ id: "t-1", name: "Michaelmas", starts_on: "2026-10-05", ends_on: "2026-12-11" }] });
    expect((await loadMonth(f.client, "c-1", new Date(2026, 11, 1))).terms).toEqual([
      { id: "t-1", name: "Michaelmas", startsOn: "2026-10-05", endsOn: "2026-12-11" },
    ]);
  });

  it("aPracticeReadErrorIsThrownAsAnErrorWithTheDatabaseMessage", async () => {
    const f = fake({ clubs: [{ week_starts_on: "monday" }], practices: () => ({ data: null, error: db("permission denied") }) });
    const err = await loadMonth(f.client, "c-1", new Date(2026, 11, 1)).catch((e) => e);
    expect(err).toBeInstanceOf(Error);
    expect(err.message).toBe("permission denied");
  });
});

describe("members", () => {
  it("readsRowersByName", async () => {
    const f = fake({ profiles: [{ id: "u-1", display_name: "Kate", side: "cox", gender: "F", category: "senior" }] });
    const members = await loadMembers(f.client, "c-1");
    expect(members).toEqual([{ id: "u-1", displayName: "Kate", side: "cox", gender: "F", category: "senior" }]);
    const q = f.queries[0];
    expect(q.calls).toContainEqual(["select", ["id, display_name, side, gender, category"]]);
    expect(q.calls).toContainEqual(["eq", ["club_id", "c-1"]]);
    expect(q.calls).toContainEqual(["eq", ["is_rower", true]]);
  });

  it("fallsBackToFewerColumnsBeforeTheMigrations", async () => {
    const f = fake({
      profiles: (q) => {
        const columns = q.calls.find(([n]) => n === "select")![1][0] as string;
        return columns.includes("gender") ? { data: null, error: db("column gender does not exist") }
          : columns.includes("side") ? { data: null, error: db("column side does not exist") }
          : { data: [{ id: "u-1", display_name: "Kate" }], error: null };
      },
    });
    const members = await loadMembers(f.client, "c-1");
    expect(members).toEqual([{ id: "u-1", displayName: "Kate", side: null, gender: null, category: null }]);
  });

  it("aMemberWithoutAnIdFailsTheRead", async () => {
    const f = fake({ profiles: [{ display_name: "Kate" }] });
    await expect(loadMembers(f.client, "c-1")).rejects.toThrow();
  });
});

describe("erg sessions, squads and next week", () => {
  const practiceRow = (i: number): Row => ({
    id: `p-${i}`, club_id: "c-1", series_id: null, starts_at: "2026-12-09T06:30:00+00:00", ends_at: "2026-12-09T08:00:00+00:00",
    title: "Water", place: null, remind: true, cancelled: false, created_by: null, practice_squads: [],
  });
  const workoutRow = { id: "k-1", club_id: "c-1", title: "Steady 6k", workout_date: "2026-12-02", start_time: "06:30:00", zone: "UT2" };

  it("monthReadsLandSessionsForTheDaysShown", async () => {
    const f = fake({ clubs: [{ week_starts_on: "monday" }], coach_workouts: [workoutRow] });
    const month = await loadMonth(f.client, "c-1", new Date(2026, 11, 1));
    expect(month.workouts).toEqual([{ id: "k-1", clubId: "c-1", practiceId: null, createdBy: null, description: null, rowerIds: [], title: "Steady 6k", workoutDate: "2026-12-02", startTime: "06:30:00", zone: "UT2", timeZone: null, testKey: null, pieces: [], audience: "club", squadIds: [] }]);
  });

  it("monthReadsAWorkoutsPiecesAudienceAndSquads", async () => {
    const row = {
      ...workoutRow, test_key: "2k", audience: "squads", coach_workout_targets: [{ squad_id: "s-1", user_id: null }],
      pieces: [{ kind: "distance", value: 2000, reps: 3, rest_ms: 300000, rate_min: 20, rate_max: 22 }, { kind: "time", value: 1200000 }, { kind: "x" }],
    };
    const f = fake({ clubs: [{ week_starts_on: "monday" }], coach_workouts: [row] });
    const [w] = (await loadMonth(f.client, "c-1", new Date(2026, 11, 1))).workouts;
    expect(w).toMatchObject({ testKey: "2k", audience: "squads", squadIds: ["s-1"] });
    expect(w.pieces).toEqual([
      { kind: "distance", value: 2000, reps: 3, restMs: 300000, rateMin: 20, rateMax: 22, splitMs: null },
      { kind: "time", value: 1200000, reps: 1, restMs: null, rateMin: null, rateMax: null, splitMs: null },
    ]);
    const q = f.queries.find((x) => x.tableName === "coach_workouts")!;
    expect(q.calls).toContainEqual(["eq", ["club_id", "c-1"]]);
    // Mon 30 Nov to Sun 3 Jan, both included.
    expect(q.calls).toContainEqual(["gte", ["workout_date", "2026-11-30"]]);
    expect(q.calls).toContainEqual(["lte", ["workout_date", "2027-01-03"]]);
  });

  it("squadNamesAreReadAndAFailureFailsTheLoad", async () => {
    const f = fake({ clubs: [{ week_starts_on: "monday" }], squads: [{ id: "s-1", name: "Novice men" }] });
    expect((await loadMonth(f.client, "c-1", new Date(2026, 11, 1))).squadNames).toEqual({ "s-1": "Novice men" });
    const g = fake({ clubs: [{ week_starts_on: "monday" }], squads: () => ({ data: null, error: db("no squads") }) });
    await expect(loadMonth(g.client, "c-1", new Date(2026, 11, 1))).rejects.toThrow("no squads");
  });

  it("nextWeekIsTheWeekAfterThisOne", async () => {
    const f = fake(
      { practices: [practiceRow(1)], attendance_responses: [{ practice_id: "p-1", user_id: "u-1", answer: "going", reason: null, checked_in_at: null }] },
      { practice_audiences: [{ practice_id: "p-1", user_id: "u-1" }] },
    );
    // Wednesday 2 Dec 2026: this week starts Mon 30 Nov, next week Mon 7 Dec to Mon 14 Dec.
    const next = await loadNextWeek(f.client, "c-1", "monday", new Date(2026, 11, 2, 9, 0));
    const q = f.queries.find((x) => x.tableName === "practices")!;
    expect(q.calls).toContainEqual(["gte", ["starts_at", new Date(2026, 11, 7).toISOString()]]);
    expect(q.calls).toContainEqual(["lt", ["starts_at", new Date(2026, 11, 14).toISOString()]]);
    expect(next.practices.map((p) => p.id)).toEqual(["p-1"]);
    expect(next.audiences["p-1"]).toEqual(new Set(["u-1"]));
    expect(next.responses["p-1"][0].answer).toBe("going");
  });

  it("availabilityWeekLeavesOutCancelledPracticesAndRacesThatDontAsk", async () => {
    const f = fake(
      {
        clubs: [{ week_starts_on: "monday" }],
        practices: [{ ...practiceRow(2), starts_at: "2026-12-10T06:30:00+00:00" }, practiceRow(1), { ...practiceRow(3), cancelled: true }],
        club_events: [
          { id: "e-1", club_id: "c-1", kind: "race", name: "Head", first_day: "2026-12-12", last_day: "2026-12-12", asks_availability: true, event_squads: [] },
          { id: "e-2", club_id: "c-1", kind: "event", name: "Social", first_day: "2026-12-12", last_day: "2026-12-12", asks_availability: false, event_squads: [] },
        ],
        event_responses: [{ event_id: "e-1", user_id: "u-1", answer: "yes", reason: null }],
      },
      { practice_audiences: [{ practice_id: "p-1", user_id: "u-1" }], event_audiences: [{ event_id: "e-1", user_id: "u-1" }] },
    );
    // Wednesday 2 Dec 2026: next week is Mon 7 to Sun 13 Dec.
    const week = await loadAvailabilityWeek(f.client, "c-1", "next", new Date(2026, 11, 2, 9, 0));
    const q = f.queries.find((x) => x.tableName === "practices")!;
    expect(q.calls).toContainEqual(["gte", ["starts_at", new Date(2026, 11, 7).toISOString()]]);
    expect(q.calls).toContainEqual(["lt", ["starts_at", new Date(2026, 11, 14).toISOString()]]);
    expect(week.days).toHaveLength(7);
    expect(week.days[0]).toEqual(new Date(2026, 11, 7));
    expect(week.practices.map((p) => p.id)).toEqual(["p-1", "p-2"]);
    expect(week.events.map((e) => e.id)).toEqual(["e-1"]);
    expect(week.eventAudiences["e-1"]).toEqual(new Set(["u-1"]));
    expect(week.eventResponses["e-1"][0].canCome).toBe(true);
    const thisWeek = await loadAvailabilityWeek(f.client, "c-1", "this", new Date(2026, 11, 2, 9, 0));
    expect(thisWeek.days[0]).toEqual(new Date(2026, 10, 30));
  });
});

describe("the editor’s reads", () => {
  it("squadsAreReadWithTheirMembersAlphabetically", async () => {
    const f = fake({ squads: [
      { id: "s-2", name: "novice men", squad_members: [{ user_id: "u-1" }] },
      { id: "s-1", name: "Senior women", squad_members: [] },
    ] });
    const squads = await loadSquads(f.client, "c-1");
    expect(squads).toEqual([
      { id: "s-2", name: "novice men", memberIds: ["u-1"] },
      { id: "s-1", name: "Senior women", memberIds: [] },
    ]);
    expect(f.queries[0].calls).toContainEqual(["select", ["id, name, squad_members(user_id)"]]);
  });

  it("aPracticeIsReadWithItsSquadsAndPlan", async () => {
    const f = fake({ practices: [{
      id: "p-1", club_id: "c-1", series_id: "ser-1", starts_at: "2026-12-14T06:30:00Z", ends_at: "2026-12-14T08:30:00Z",
      title: "Circuits", place: null, remind: false, cancelled: false, kind: "mixed", rounds: 3,
      plan: [{ type: "erg", measure: "time", value: 1_200_000, rate: 20 }], practice_squads: [{ squad_id: "s-1" }],
    }] });
    const p = await loadPractice(f.client, "p-1");
    expect(p).toMatchObject({ id: "p-1", seriesId: "ser-1", kind: "mixed", rounds: 3, remind: false, squadIds: ["s-1"] });
    expect(p.plan).toHaveLength(1);
  });

  it("theLastInASeriesIsTheLatestThatIsntCancelled", async () => {
    const f = fake({ practices: [{
      id: "p-9", club_id: "c-1", series_id: "ser-1", starts_at: "2027-02-01T06:30:00Z", ends_at: "2027-02-01T08:30:00Z",
      practice_squads: [],
    }] });
    const last = await lastInSeries(f.client, "ser-1");
    expect(last?.id).toBe("p-9");
    const calls = f.queries[0].calls;
    expect(calls).toContainEqual(["eq", ["series_id", "ser-1"]]);
    expect(calls).toContainEqual(["eq", ["cancelled", false]]);
    expect(calls).toContainEqual(["order", ["starts_at", { ascending: false }]]);
    expect(calls).toContainEqual(["limit", [1]]);
    expect(await lastInSeries(fake({ practices: [] }).client, "ser-1")).toBeNull();
  });
});

describe("attendance reads", () => {
  it("termsClubPracticesAndMarksAreReadForTheClub", async () => {
    const f = fake({
      club_terms: [{ id: "t-1", name: "Michaelmas", starts_on: "2026-10-05", ends_on: "2026-12-11" }],
      practices: [{ id: "p-1", club_id: "c-1", starts_at: "2026-12-01T06:30:00Z", ends_at: "2026-12-01T08:00:00Z", cancelled: true }],
      attendance_marks: [{ practice_id: "p-1", user_id: "u-1", mark: "late", set_by: null, set_at: "2026-12-01T09:00:00Z" }],
    });
    expect(await loadTerms(f.client, "c-1")).toEqual([{ id: "t-1", name: "Michaelmas", startsOn: "2026-10-05", endsOn: "2026-12-11" }]);
    const practices = await loadClubPractices(f.client, "c-1", new Date(2026, 11, 1), new Date(2026, 11, 2));
    expect(practices.map((p) => [p.id, p.cancelled])).toEqual([["p-1", true]]);
    const practiceCalls = f.queries.find((q) => q.tableName === "practices")!.calls;
    expect(practiceCalls).toContainEqual(["eq", ["club_id", "c-1"]]);
    expect((await loadMarksFor(f.client, ["p-1"])).map((m) => [m.userId, m.mark])).toEqual([["u-1", "late"]]);
    expect(await loadMarksFor(f.client, [])).toEqual([]);
  });

  it("weekStartIsReadThrowingDatabaseErrors", async () => {
    expect(await loadWeekStart(fake({ clubs: [{ week_starts_on: "sunday" }] }).client, "c-1")).toBe("sunday");
    expect(await loadWeekStart(fake({ clubs: [] }).client, "c-1")).toBe("monday");
    const err = await loadWeekStart(fake({ clubs: () => ({ data: null, error: db("permission denied") }) }).client, "c-1").catch((e) => e);
    expect(err.message).toBe("permission denied");
  });
});

describe("saving the rest of a series of outings", () => {
  const week = (i: number): Row => ({
    id: `p-${i}`, club_id: "c", starts_at: `2026-10-${13 + i * 7}T06:30:00+00:00`, ends_at: `2026-10-${13 + i * 7}T08:00:00+00:00`, title: "Water",
    place: null, remind: true, cancelled: false, series_id: "s", kind: "practice", activity: "water", rounds: 1, plan: [], practice_squads: [],
  });
  const boats = (i: number, o: Row = {}): Row => ({
    id: `ws-${i}`, club_id: "c", practice_id: `p-${i}`, event_id: null, title: "Water", starts_at: week(i).starts_at, ends_at: week(i).ends_at,
    meet_at: `Door ${i}`, plan: `Plan ${i}`, ...o,
  });
  const run = async (waters: Row[], changes: { title?: string; meetAt?: string; plan?: string }) => {
    const f = fake({ practices: [week(1), week(2)], water_sessions: waters });
    await saveOutingSeries(f.client, "p-1", draft({ title: changes.title ?? "Water" }), "Water", changes);
    return f.rpc.mock.calls as Array<[string, Row]>;
  };

  it("aNewNameLeavesEveryWeeksMeetingPlaceAndPlan", async () => {
    const calls = await run([boats(1), boats(2)], { title: "Steady" });
    expect(calls.map((c) => c[0])).toEqual(["update_practice", "save_water_session", "save_water_session"]);
    expect(calls[0][1]).toMatchObject({ p_practice: "p-1", p_rest_of_series: true, p_title: "Steady" });
    expect(calls[2][1]).toMatchObject({ p_session: "ws-2", p_practice: "p-2", p_title: "Steady", p_meet_at: "Door 2", p_plan: "Plan 2" });
  });
  it("aNewPlanLeavesEveryWeeksMeetingPlace", async () => {
    const calls = await run([boats(1), boats(2)], { plan: "4 × 1km" });
    expect(calls[2][1]).toMatchObject({ p_meet_at: "Door 2", p_plan: "4 × 1km" });
  });
  it("aWeekWithNoneYetGetsOneBeforeTheNameChanges", async () => {
    const calls = await run([boats(1)], { title: "Steady" });
    expect(calls.map((c) => [c[0], c[1].p_session])).toEqual([["save_water_session", null], ["update_practice", undefined], ["save_water_session", "ws-1"]]);
  });
  it("boatsWithANameOfTheirOwnAreLeftAlone", async () => {
    const calls = await run([boats(1), boats(2, { title: "Novice eights" })], { title: "Steady" });
    expect(calls.filter((c) => c[0] === "save_water_session").map((c) => c[1].p_session)).toEqual(["ws-1"]);
  });
});
