import type { SupabaseClient } from "@supabase/supabase-js";
import { vi } from "vitest";
import { loadRosterData } from "./rosterData";

/** A chainable query: every method returns it; awaiting it (or .range) resolves with `rows`. */
function query(rows: unknown[] | ((from: number, to: number) => unknown[]), log: string[], table: string, error: unknown = null) {
  const q: Record<string, unknown> = {};
  for (const m of ["select", "eq", "in", "gte", "order"]) q[m] = (...a: unknown[]) => { log.push(`${table}.${m}(${a.join(",")})`); return q; };
  q.range = (from: number, to: number) => Promise.resolve({
    data: error ? null : typeof rows === "function" ? rows(from, to) : rows.slice(from, to + 1), error,
  });
  q.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: error ? null : rows, error }).then(ok);
  return q;
}

function clientWith(sessions: unknown[], opts: { rpcError?: unknown; sessionsError?: unknown } = {}) {
  const log: string[] = [];
  const client = {
    from: vi.fn((table: string) => {
      switch (table) {
        case "profiles": return query([{ id: "r1", gender: "M" }, { id: "r2", gender: "F" }], log, table);
        case "squads": return query([{ id: "q1", name: "Zed", squad_members: [] }, { id: "q2", name: "alpha", squad_members: [{ user_id: "r1" }] }], log, table);
        case "sessions": return query(sessions, log, table, opts.sessionsError);
        case "declared_bests": return query([{ id: "b1", user_id: "r1", distance_m: 2000, time_ms: 420000, set_on: "2026-09-01" }], log, table);
        default: return query([], log, table);
      }
    }),
    rpc: vi.fn().mockResolvedValue({ data: [{ user_id: "r1", birth_date: "2000-01-01", weight_kg: 80 }], error: opts.rpcError ?? null }),
  };
  return { client: client as unknown as SupabaseClient, log, raw: client };
}

test("rosterLoadsPastOneThousandSessions", async () => {
  const sessions = Array.from({ length: 1500 }, (_, i) => ({ id: `s${i}`, user_id: "r1", session_date: "2026-10-01", zone: null, rpe: null, segments: [] }));
  const { client } = clientWith(sessions);
  const data = await loadRosterData(client, "club-1", new Date(2026, 9, 4));
  expect(data.sessions).toHaveLength(1500);
  expect(data.profiles).toHaveLength(2);
});

test("rosterReadsMatchTheIPhone", async () => {
  const { client, log, raw } = clientWith([]);
  const data = await loadRosterData(client, "club-1", new Date(2026, 9, 4));
  expect(log).toContain("profiles.eq(is_rower,true)");
  expect(log).toContain("sessions.eq(type,erg)");
  expect(log).toContain("sessions.gte(session_date,2026-07-06)");
  expect(log).toContain("daily_totals.gte(day,2026-08-05)");
  expect(log.find((l) => l.startsWith("sessions.select"))).toBe(
    "sessions.select(user_id, id, session_date, zone, rpe, segments(id, label, position, distance_m, time_ms, split_ms, rate, rep_distance_m), test_results(segment_id))",
  );
  expect(raw.rpc).toHaveBeenCalledWith("coach_athlete_details", { p_users: ["r1", "r2"] });
  expect(data.squads.map((s) => s.name)).toEqual(["alpha", "Zed"]);
  expect(data.privateDetails.r1).toEqual({ birth_date: "2000-01-01", weight_kg: 80 });
  expect(data.declaredBests).toHaveLength(1);
});

test("rosterWithoutPrivateDetailsStillLoads", async () => {
  const { client } = clientWith([], { rpcError: { message: "permission denied" } });
  const data = await loadRosterData(client, "club-1", new Date(2026, 9, 4));
  expect(data.privateDetails).toEqual({});
});

test("rosterSurfacesTheDatabaseMessage", async () => {
  const { client } = clientWith([], { sessionsError: { message: "JWT expired" } });
  await expect(loadRosterData(client, "club-1", new Date(2026, 9, 4))).rejects.toThrow("JWT expired");
});
