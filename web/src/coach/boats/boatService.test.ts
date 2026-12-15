import type { SupabaseClient } from "@supabase/supabase-js";
import { vi } from "vitest";
import {
  addSavedBoat, availabilityOf, boatsOfSessions, deleteSavedBoat, deleteSessionBoat, deleteWaterSession, savedBoats,
  saveSavedBoat, saveSessionBoat, saveWaterSession, sendWaterSession, sessionForEvent, sessionForPractice, sessionsFrom,
} from "./boatService";
import type { BoatDraft, SessionDraft } from "./boatService";

type Result = { data: unknown; error: unknown };
type Row = Record<string, unknown>;

/** A query builder that stands in for the client's: every filter returns itself, a range or single resolves. */
class Query implements PromiseLike<Result> {
  readonly calls: Array<[string, unknown[]]> = [];
  constructor(private readonly rows: Row[] | ((q: Query) => Result)) {}
  private note(name: string, args: unknown[]) { this.calls.push([name, args]); return this; }
  select(...a: unknown[]) { return this.note("select", a); }
  eq(...a: unknown[]) { return this.note("eq", a); }
  gte(...a: unknown[]) { return this.note("gte", a); }
  lt(...a: unknown[]) { return this.note("lt", a); }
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
  then<A, B>(ok?: ((v: Result) => A | PromiseLike<A>) | null, no?: ((e: unknown) => B | PromiseLike<B>) | null) {
    return Promise.resolve(this.result()).then(ok, no);
  }
}

function fake(tables: Record<string, Row[]>, rpcs: Record<string, Result | Row[]> = {}) {
  const queries: Array<{ table: string; q: Query }> = [];
  const rpc = vi.fn((name: string, _params: unknown) => {
    const given = rpcs[name];
    const result: Result = given === undefined ? { data: null, error: null } : Array.isArray(given) ? { data: given, error: null } : given;
    return new Query(() => result);
  });
  const client = {
    from: (table: string) => {
      const q = new Query(tables[table] ?? []);
      queries.push({ table, q });
      return q;
    },
    rpc,
  } as unknown as SupabaseClient;
  return { client, rpc, queries };
}

const sessionRow = (o: Row = {}): Row => ({
  id: "ws-1", club_id: "c-1", practice_id: null, event_id: null, title: "Water", starts_at: "2026-10-20T05:30:00Z",
  ends_at: "2026-10-20T07:00:00Z", meet_at: null, plan: null, created_by: null, ...o,
});

const sessionDraft = (o: Partial<SessionDraft> = {}): SessionDraft => ({
  title: "  Water  ", startsAt: new Date(2026, 9, 20, 6, 30), endsAt: new Date(2026, 9, 20, 8, 0), meetAt: " ", plan: " Steady ",
  practiceId: null, eventId: null, ...o,
});

const boatDraft = (o: Partial<BoatDraft> = {}): BoatDraft => ({
  name: " M1 four ", setup: { type: "4-", rigging: "stroke", sides: null },
  seats: [{ seat: 1, userId: "u-1" }, { seat: 2, userId: "u-2" }], colour: "#e5484d", ...o,
});

describe("boat writes", () => {
  it("colourSentUppercase", async () => {
    const f = fake({}, { save_session_boat: { data: "b-1", error: null }, save_saved_boat: { data: "sb-1", error: null } });
    await saveSessionBoat(f.client, null, "ws-1", boatDraft(), "crew");
    await saveSavedBoat(f.client, null, boatDraft({ colour: " #0090ff " }));
    expect(f.rpc.mock.calls[0][1]).toMatchObject({ p_colour: "#E5484D" });
    expect(f.rpc.mock.calls[1][1]).toMatchObject({ p_colour: "#0090FF" });
  });

  it("anUnreadableColourIsSentAsNone", async () => {
    const f = fake({}, { save_saved_boat: { data: "sb-1", error: null } });
    await saveSavedBoat(f.client, null, boatDraft({ colour: "red" }));
    expect(f.rpc.mock.calls[0][1]).toMatchObject({ p_colour: null });
  });

  it("seatsAsJson", async () => {
    const f = fake({}, { save_session_boat: { data: "b-1", error: null } });
    const id = await saveSessionBoat(f.client, null, "ws-1", boatDraft(), "boat");
    expect(id).toBe("b-1");
    expect(f.rpc).toHaveBeenCalledWith("save_session_boat", {
      p_boat: null, p_session: "ws-1", p_name: "M1 four", p_type: "4-", p_rigging: "stroke", p_sides: null,
      p_seats: [{ seat: 1, user: "u-1" }, { seat: 2, user: "u-2" }], p_keep_saved: false, p_colour: "#E5484D",
    });
  });

  it("savedBoatSendsWhatTheIPhoneSends", async () => {
    const f = fake({}, { save_saved_boat: { data: "sb-1", error: null } });
    await saveSavedBoat(f.client, "sb-1", boatDraft({ setup: { type: "2x", rigging: "custom", sides: "SB" }, colour: null }));
    expect(f.rpc).toHaveBeenCalledWith("save_saved_boat", {
      p_saved: "sb-1", p_name: "M1 four", p_type: "2x", p_rigging: "custom", p_sides: "SB",
      p_seats: [{ seat: 1, user: "u-1" }, { seat: 2, user: "u-2" }], p_colour: null,
    });
  });

  it("aSavedCrewsBoatKeepsItsLinkAndSavesWithoutItBeforeTheUpdateIsRun", async () => {
    const f = fake({}, { save_linked_boat: { data: "b-1", error: null } });
    expect(await saveSessionBoat(f.client, "b-1", "ws-1", boatDraft(), "linked")).toBe("b-1");
    expect(f.rpc).toHaveBeenCalledTimes(1);
    expect(f.rpc.mock.calls[0][1]).not.toHaveProperty("p_keep_saved");
    const old = fake({}, { save_linked_boat: { data: null, error: { code: "PGRST202", message: "x" } }, save_session_boat: { data: "b-1", error: null } });
    expect(await saveSessionBoat(old.client, "b-1", "ws-1", boatDraft(), "linked")).toBe("b-1");
    expect(old.rpc.mock.calls[1]).toEqual(["save_session_boat", expect.objectContaining({ p_keep_saved: false })]);
    const clash = fake({}, { save_linked_boat: { data: null, error: { code: "P0001", message: "Ben is already in M1 four." } } });
    await expect(saveSessionBoat(clash.client, "b-1", "ws-1", boatDraft(), "linked")).rejects.toThrow("Ben is already in M1 four.");
  });

  it("serverErrorPassedThrough", async () => {
    const f = fake({}, { save_session_boat: { data: null, error: { message: "Ben is already in M1 four." } } });
    const err = await saveSessionBoat(f.client, null, "ws-1", boatDraft(), "boat").catch((e) => e);
    expect(err).toBeInstanceOf(Error);
    expect(err.message).toBe("Ben is already in M1 four.");
  });

  it("saveReadsAgain", async () => {
    const f = fake({ water_sessions: [sessionRow({ practice_id: "p-1" })] }, { save_water_session: { data: "ws-1", error: null } });
    const session = await saveWaterSession(f.client, null, sessionDraft({ practiceId: "p-1" }));
    expect(f.rpc).toHaveBeenCalledWith("save_water_session", {
      p_session: null, p_title: "Water", p_starts_at: "2026-10-20T05:30:00Z", p_ends_at: "2026-10-20T07:00:00Z",
      p_meet_at: null, p_plan: "Steady", p_practice: "p-1", p_event: null,
    });
    const read = f.queries.find((x) => x.table === "water_sessions");
    expect(read?.q.calls).toContainEqual(["eq", ["id", "ws-1"]]);
    expect(session.id).toBe("ws-1");
    expect(session.practiceId).toBe("p-1");
  });

  it("otherWritesSendTheirParameters", async () => {
    const f = fake({}, { add_saved_boat: { data: "b-9", error: null }, send_water_session: { data: 7, error: null } });
    expect(await addSavedBoat(f.client, "sb-1", "ws-1")).toBe("b-9");
    expect(await sendWaterSession(f.client, "ws-1")).toBe(7);
    await deleteWaterSession(f.client, "ws-1");
    await deleteSessionBoat(f.client, "b-1");
    await deleteSavedBoat(f.client, "sb-1");
    expect(f.rpc.mock.calls).toEqual([
      ["add_saved_boat", { p_saved: "sb-1", p_session: "ws-1" }],
      ["send_water_session", { p_session: "ws-1" }],
      ["delete_water_session", { p_session: "ws-1" }],
      ["delete_session_boat", { p_boat: "b-1" }],
      ["delete_saved_boat", { p_saved: "sb-1" }],
    ]);
  });

  it("deleteThrowsTheDatabaseMessage", async () => {
    const f = fake({}, { delete_water_session: { data: null, error: { message: "Only a coach can do that." } } });
    await expect(deleteWaterSession(f.client, "ws-1")).rejects.toThrow("Only a coach can do that.");
  });
});

describe("boat reads", () => {
  it("findsTheSessionPlannedFromAPracticeOrARace", async () => {
    const f = fake({ water_sessions: [sessionRow({ practice_id: "p-1" })] });
    const found = await sessionForPractice(f.client, "p-1");
    expect(found?.id).toBe("ws-1");
    const q = f.queries[0].q;
    expect(q.calls).toContainEqual(["eq", ["practice_id", "p-1"]]);
    expect(q.calls).toContainEqual(["limit", [1]]);

    const g = fake({ water_sessions: [] });
    expect(await sessionForEvent(g.client, "e-1")).toBeNull();
    expect(g.queries[0].q.calls).toContainEqual(["eq", ["event_id", "e-1"]]);
  });

  it("boatsDecodeWithSeatsSavedAndColour", async () => {
    const f = fake({
      session_boats: [{
        id: "b-1", session_id: "ws-1", position: 1, name: "M1 four", boat_type: "4-", rigging: "custom", sides: "SBSB",
        saved_boat_id: "sb-1", sent_at: "2026-10-19T10:00:00Z", colour: "#E5484D",
        session_boat_seats: [{ seat: 1, user_id: "u-1" }],
      }],
    });
    const [boat] = await boatsOfSessions(f.client, ["ws-1"]);
    expect(boat).toMatchObject({
      id: "b-1", sessionId: "ws-1", name: "M1 four", boatType: "4-", rigging: "custom", sides: "SBSB",
      savedBoatId: "sb-1", colour: "#E5484D", seats: [{ seat: 1, userId: "u-1" }],
    });
    expect(boat.sentAt).toEqual(new Date("2026-10-19T10:00:00Z"));
    expect((await boatsOfSessions(f.client, []))).toEqual([]);
  });

  it("savedBoatCountsItsUses", async () => {
    const f = fake({
      saved_boats: [{ id: "sb-1", name: "A", boat_type: "2x", rigging: null, colour: null, saved_boat_seats: [], session_boats: [{ count: 3 }] }],
    });
    const [saved] = await savedBoats(f.client, "c-1");
    expect(saved).toMatchObject({ id: "sb-1", boatType: "2x", rigging: "stroke", uses: 3, seats: [] });
  });

  it("sessionsFromSendsInstantsWithoutMilliseconds", async () => {
    const f = fake({ water_sessions: [sessionRow()] });
    await sessionsFrom(f.client, "c-1", new Date("2026-10-20T05:30:00.123Z"));
    expect(f.queries[0].q.calls).toContainEqual(["gte", ["starts_at", "2026-10-20T05:30:00Z"]]);
  });

  it("availabilityFromAPracticeSplitsGoingAndCant", async () => {
    const f = fake({
      attendance_responses: [
        { practice_id: "p-1", user_id: "u-1", answer: "going", reason: null },
        { practice_id: "p-1", user_id: "u-2", answer: "cant", reason: "Exam" },
      ],
    });
    const session = (await sessionForPractice(fake({ water_sessions: [sessionRow({ practice_id: "p-1" })] }).client, "p-1"))!;
    const a = await availabilityOf(f.client, session);
    expect([...a!.available]).toEqual(["u-1"]);
    expect(a!.cant.get("u-2")).toBe("Exam");
  });

  it("availabilityFromARaceUsesYes", async () => {
    const f = fake({
      event_responses: [
        { event_id: "e-1", user_id: "u-1", answer: "yes", reason: "Back by 4" },
        { event_id: "e-1", user_id: "u-2", answer: "no", reason: null },
      ],
    });
    const session = (await sessionForEvent(fake({ water_sessions: [sessionRow({ event_id: "e-1" })] }).client, "e-1"))!;
    const a = await availabilityOf(f.client, session);
    expect([...a!.available]).toEqual(["u-1"]);
    expect(a!.cant.has("u-2")).toBe(true);
    expect(a!.cant.get("u-2")).toBeNull();
    expect([...a!.notes]).toEqual([["u-1", "Back by 4"]]);
  });

  it("availabilityIsNullWithNeitherPracticeNorRace", async () => {
    const session = (await sessionForPractice(fake({ water_sessions: [sessionRow()] }).client, "x"))!;
    expect(await availabilityOf(fake({}).client, session)).toBeNull();
  });
});
