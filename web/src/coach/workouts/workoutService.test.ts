import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { decodeWorkout } from "../calendar/calendarService";
import type { WorkoutPiece } from "../rules/calendarTypes";
import { clubWorkouts, loadWorkout, deleteWorkout, encodePiece, linkedSessions, saveErgSession, workoutAudiences, type AskDraft, type WorkoutDraft } from "./workoutService";

const ask = (o: Partial<AskDraft> = {}): AskDraft => ({ ask: true, minutes: 90, place: "", remind: true, ...o });

type Result = { data: unknown; error: unknown };
type Row = Record<string, unknown>;

/** Stands in for the client's query builder: filters return itself, a range resolves with its slice of the rows. */
class Query implements PromiseLike<Result> {
  readonly calls: Array<[string, unknown[]]> = [];
  constructor(private readonly result: Result) {}
  private note(name: string, args: unknown[]) { this.calls.push([name, args]); return this; }
  select(...a: unknown[]) { return this.note("select", a); }
  eq(...a: unknown[]) { return this.note("eq", a); }
  in(...a: unknown[]) { return this.note("in", a); }
  order(...a: unknown[]) { return this.note("order", a); }
  range(from: number, to: number): Promise<Result> {
    this.note("range", [from, to]);
    const { data, error } = this.result;
    return Promise.resolve(Array.isArray(data) ? { data: data.slice(from, to + 1), error } : this.result);
  }
  then<A, B>(ok?: ((v: Result) => A | PromiseLike<A>) | null, no?: ((e: unknown) => B | PromiseLike<B>) | null) {
    return Promise.resolve(this.result).then(ok, no);
  }
}

function fake(tables: Record<string, Row[]> = {}, rpcs: Record<string, Result> = {}) {
  const queries: Array<{ table: string; q: Query }> = [];
  const rpc = vi.fn((name: string, _params?: unknown) => new Query(rpcs[name] ?? { data: null, error: null }));
  const client = {
    from: (table: string) => {
      const q = new Query({ data: tables[table] ?? [], error: null });
      queries.push({ table, q });
      return q;
    },
    rpc,
  } as unknown as SupabaseClient;
  return { client, rpc, queries };
}

const piece = (o: Partial<WorkoutPiece> = {}): WorkoutPiece => ({ kind: "distance", value: 2000, reps: 3, restMs: 300_000, rateMin: 26, rateMax: 28, splitMs: null, ...o });
const draft = (o: Partial<WorkoutDraft> = {}): WorkoutDraft => ({
  title: "  3 × 2,000m ", date: new Date(2026, 9, 7), startTime: "06:30", description: "  ", zone: "AT", testKey: null,
  pieces: [piece()], audience: "club", squadIds: ["s-1"], rowerIds: ["r-1"], ...o,
});

describe("erg session writes", () => {
  it("aNewOneSendsEveryKeyAndItsAskDetails", async () => {
    const f = fake({}, { save_erg_session: { data: "w-1", error: null } });
    expect(await saveErgSession(f.client, null, draft(), ask({ place: " Erg room " }))).toBe("w-1");
    expect(f.rpc).toHaveBeenCalledWith("save_erg_session", {
      p_workout: null,
      p_title: "3 × 2,000m", p_date: "2026-10-07", p_start_time: "06:30", p_description: null, p_zone: "AT", p_test_key: null,
      p_pieces: [{ kind: "distance", value: 2000, reps: 3, rest_ms: 300_000, rate_min: 26, rate_max: 28 }],
      p_audience: "club", p_squads: [], p_rowers: [],
      p_ask: true, p_minutes: 90, p_place: "Erg room", p_remind: true, p_time_zone: "Europe/London",
    });
  });
  it("aTestDayIsAlwaysAnAndOnlyTheChosenAudienceIsSent", async () => {
    const f = fake({}, { save_erg_session: { data: "w-1", error: null } });
    const off = ask({ ask: false });
    await saveErgSession(f.client, null, draft({ testKey: "2k", zone: "UT2", audience: "squads", startTime: null, description: " Bring a towel " }), off);
    expect(f.rpc.mock.calls[0][1]).toMatchObject({
      p_zone: "AN", p_test_key: "2k", p_start_time: null, p_description: "Bring a towel", p_squads: ["s-1"], p_rowers: [], p_ask: false, p_place: null,
    });
    await saveErgSession(f.client, null, draft({ audience: "rowers" }), off);
    expect(f.rpc.mock.calls[1][1]).toMatchObject({ p_squads: [], p_rowers: ["r-1"] });
  });
  it("anEditSendsTheErgSessionsId", async () => {
    const f = fake({}, { save_erg_session: { data: "w-9", error: null } });
    await saveErgSession(f.client, "w-9", draft(), ask());
    expect(f.rpc).toHaveBeenCalledTimes(1);
    expect(f.rpc.mock.calls[0][1]).toMatchObject({ p_workout: "w-9", p_title: "3 × 2,000m" });
  });
  it("anEditKeepsTheZoneItWasSetIn", async () => {
    const f = fake({}, { save_erg_session: { data: "w-9", error: null } });
    await saveErgSession(f.client, "w-9", draft(), ask(), "Europe/Rome");
    expect(f.rpc.mock.calls[0][1]).toMatchObject({ p_time_zone: "Europe/Rome" });
  });
  it("aStartTimeNotInHoursAndMinutesIsRefusedBeforeAnythingIsSent", async () => {
    const f = fake();
    await expect(saveErgSession(f.client, null, draft({ startTime: "6:30" }), ask())).rejects.toThrow("HH:mm");
    await expect(saveErgSession(f.client, "w", draft({ startTime: "06:30:00" }), ask())).rejects.toThrow("HH:mm");
    expect(f.rpc).not.toHaveBeenCalled();
  });
  it("deleteSendsTheWorkout", async () => {
    const f = fake();
    await deleteWorkout(f.client, "w-9");
    expect(f.rpc).toHaveBeenCalledWith("delete_workout", { p_workout: "w-9" });
  });
  it("databaseMessagesPassThroughUnchanged", async () => {
    const f = fake({}, {
      save_erg_session: { data: null, error: { message: "Choose at least one squad." } },
      delete_workout: { data: null, error: { message: "Only your club’s coaches can delete erg sessions." } },
    });
    await expect(saveErgSession(f.client, null, draft(), ask())).rejects.toThrow(new Error("Choose at least one squad."));
    await expect(deleteWorkout(f.client, "w")).rejects.toThrow("Only your club’s coaches can delete erg sessions.");
  });
});

describe("stored shapes", () => {
  it("aWorkoutReadsBackWithItsPiecesAndTargets", () => {
    const workout = decodeWorkout({
      id: "w-1", club_id: "c-1", created_by: null, title: "3 × 2,000m", workout_date: "2026-10-07", start_time: "06:30:00",
      description: null, zone: "AT", test_key: null, audience: "squads",
      pieces: [{ kind: "distance", value: 2000, reps: 3, rest_ms: 300_000, rate_min: 26, rate_max: 28 }],
      coach_workout_targets: [{ squad_id: "s-1", user_id: null }],
    });
    expect(workout.pieces?.[0].reps).toBe(3);
    expect(workout.pieces?.[0].splitMs).toBeNull();
    expect(workout.squadIds).toEqual(["s-1"]);
    expect(workout.audience).toBe("squads");
    const text = JSON.stringify(workout.pieces!.map(encodePiece));
    expect(text).toContain('"rest_ms":300000');
    expect(text).not.toContain('"id"');
  });
  it("rowersComeFromTheTargetsToo", () => {
    const workout = decodeWorkout({
      id: "w", club_id: "c", title: "x", workout_date: "2026-10-07", audience: "rowers",
      coach_workout_targets: [{ squad_id: null, user_id: "r-1" }, { squad_id: null, user_id: "r-2" }],
    });
    expect(workout.rowerIds).toEqual(["r-1", "r-2"]);
    expect(workout.pieces).toEqual([]);
  });
});

describe("erg session reads", () => {
  it("clubWorkoutsReadsEveryPageNewestFirst", async () => {
    const rows = Array.from({ length: 1500 }, (_, i) => ({ id: `w-${i}`, club_id: "c", title: "x", workout_date: "2026-10-07" }));
    const f = fake({ coach_workouts: rows });
    const all = await clubWorkouts(f.client, "c");
    expect(all).toHaveLength(1500);
    expect(f.queries[0].q.calls).toContainEqual(["order", ["workout_date", { ascending: false }]]);
  });
  it("loadWorkoutReadsOneAndThrowsTheDatabaseMessage", async () => {
    const row = { id: "w-1", club_id: "c", title: "x", workout_date: "2026-10-07", audience: "club" };
    const one = (result: Result) => ({ from: () => ({ select: () => ({ eq: () => ({ single: () => Promise.resolve(result) }) }) }) }) as unknown as SupabaseClient;
    expect((await loadWorkout(one({ data: row, error: null }), "w-1")).id).toBe("w-1");
    await expect(loadWorkout(one({ data: null, error: { message: "No rows." } }), "w-1")).rejects.toThrow("No rows.");
  });
  it("workoutAudiencesGroupsByWorkout", async () => {
    const f = fake({}, { workout_audiences: { data: [{ workout_id: "a", user_id: "1" }, { workout_id: "a", user_id: "2" }, { workout_id: "b", user_id: "1" }], error: null } });
    const map = await workoutAudiences(f.client, ["a", "b"]);
    expect([...map.get("a")!]).toEqual(["1", "2"]);
    expect([...map.get("b")!]).toEqual(["1"]);
    expect((await workoutAudiences(f.client, [])).size).toBe(0);
  });
  it("linkedSessionsWorkOutAMissingSplit", async () => {
    const f = fake({ sessions: [{
      id: "s", user_id: "u", workout_id: "w", session_date: "2026-10-07",
      segments: [{ position: 0, label: "main", distance_m: 2000, time_ms: 420_000, split_ms: null, rate: 27, rep_distance_m: null }],
    }] });
    const [session] = await linkedSessions(f.client, ["w"]);
    expect(session).toMatchObject({ userId: "u", workoutId: "w" });
    expect(session.segments[0]).toMatchObject({ sessionDate: "2026-10-07", splitMs: 105_000, rate: 27 });
  });
});
