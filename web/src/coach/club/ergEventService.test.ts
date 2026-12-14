import type { SupabaseClient } from "@supabase/supabase-js";
import { vi } from "vitest";
import { at } from "../rules/testFixtures";
import { deleteErgEvent, loadBoard, loadErgEvent, loadErgEvents, loadViewerIsRower, saveErgEvent } from "./ergEventService";

const clientWith = (rpc: ReturnType<typeof vi.fn>) => ({ rpc }) as unknown as SupabaseClient;
const ok = (data: unknown = null) => vi.fn().mockResolvedValue({ data, error: null });
const fields = { title: "  Club 2k day ", distanceM: 2000 as number | null, durationMs: null as number | null, startsAt: new Date("2026-11-07T09:00:00.000Z"), endsAt: new Date("2026-11-07T12:00:00.000Z") };

test("saveErgEventSendsADistanceWithNoTimeAsMoments", async () => {
  const rpc = ok("e-1");
  expect(await saveErgEvent(clientWith(rpc), null, { ...fields, durationMs: 99 })).toBe("e-1");
  expect(rpc).toHaveBeenCalledWith("save_erg_event", { p_id: null, p_title: "Club 2k day", p_distance_m: 2000, p_duration_ms: null, p_starts: "2026-11-07T09:00:00Z", p_ends: "2026-11-07T12:00:00Z" });
});

test("saveErgEventSendsATimeWithNoDistanceAndKeepsTheId", async () => {
  const rpc = ok("e-1");
  await saveErgEvent(clientWith(rpc), "e-1", { ...fields, distanceM: null, durationMs: 1_800_000 });
  expect(rpc).toHaveBeenCalledWith("save_erg_event", { p_id: "e-1", p_title: "Club 2k day", p_distance_m: null, p_duration_ms: 1_800_000, p_starts: "2026-11-07T09:00:00Z", p_ends: "2026-11-07T12:00:00Z" });
});

test("saveAndDeleteShowTheDatabasesMessage", async () => {
  const rpc = vi.fn().mockResolvedValue({ data: null, error: { message: "That event no longer exists." } });
  await expect(saveErgEvent(clientWith(rpc), "e-1", fields)).rejects.toMatchObject({ message: "That event no longer exists." });
  await expect(deleteErgEvent(clientWith(rpc), "e-1")).rejects.toMatchObject({ message: "That event no longer exists." });
  const good = ok();
  await deleteErgEvent(clientWith(good), "e-1");
  expect(good).toHaveBeenCalledWith("delete_erg_event", { p_id: "e-1" });
});

test("theBoardIsAskedForAndComesBackInBoardOrder", async () => {
  const rpc = ok([
    { user_id: "u-1", display_name: "Slow", gender: "M", category: "senior", distance_m: 2000, time_ms: 430_000 },
    { user_id: "u-2", display_name: "Fast", gender: null, category: null, distance_m: 2000, time_ms: 401_000 },
  ]);
  const event = { id: "e-1", clubId: "c-1", title: "T", distanceM: 2000, durationMs: null, startsAt: at(2026, 11, 7, 9), endsAt: at(2026, 11, 7, 12) };
  const board = await loadBoard(clientWith(rpc), event);
  expect(rpc).toHaveBeenCalledWith("erg_event_board", { p_event: "e-1" });
  expect(board.map((r) => r.displayName)).toEqual(["Fast", "Slow"]);
  expect(board[1]).toMatchObject({ userId: "u-1", gender: "M", category: "senior", distanceM: 2000, timeMs: 430_000 });
});

/** A query chain that ends in the given result, whichever way it is finished (order, single). */
function table(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {};
  for (const name of ["select", "eq", "order"]) chain[name] = vi.fn(() => chain);
  chain.single = vi.fn(() => Promise.resolve(result));
  chain.then = (resolve: (r: unknown) => unknown) => resolve(result);
  const from = vi.fn(() => chain);
  return { client: { from } as unknown as SupabaseClient, from, chain };
}
const row = { id: "e-1", club_id: "c-1", title: "Club 2k day", distance_m: 2000, duration_ms: null, starts_at: "2026-11-07T09:00:00Z", ends_at: "2026-11-07T12:00:00Z" };

test("loadErgEventsReadsTheClubsEventsLatestFirst", async () => {
  const { client, from, chain } = table({ data: [row, { ...row, id: "e-2", distance_m: null, duration_ms: 1_800_000 }], error: null });
  const events = await loadErgEvents(client, "c-1");
  expect(from).toHaveBeenCalledWith("erg_events");
  expect(chain.eq).toHaveBeenCalledWith("club_id", "c-1");
  expect(chain.order).toHaveBeenCalledWith("starts_at", { ascending: false });
  expect(events[0]).toEqual({ id: "e-1", clubId: "c-1", title: "Club 2k day", distanceM: 2000, durationMs: null, startsAt: new Date("2026-11-07T09:00:00Z"), endsAt: new Date("2026-11-07T12:00:00Z") });
  expect(events[1]).toMatchObject({ distanceM: null, durationMs: 1_800_000 });
});

test("loadErgEventReadsOneAndAnErrorIsThrown", async () => {
  const one = table({ data: row, error: null });
  expect((await loadErgEvent(one.client, "e-1")).title).toBe("Club 2k day");
  expect(one.chain.eq).toHaveBeenCalledWith("id", "e-1");
  const bad = table({ data: null, error: { message: "No rows" } });
  await expect(loadErgEvent(bad.client, "e-1")).rejects.toMatchObject({ message: "No rows" });
  await expect(loadErgEvents(table({ data: null, error: { message: "down" } }).client, "c-1")).rejects.toMatchObject({ message: "down" });
});

test("loadViewerIsRowerReadsIsRowerAndAnUnreadableAnswerIsYes", async () => {
  expect(await loadViewerIsRower(table({ data: { is_rower: false }, error: null }).client, "u-1")).toBe(false);
  expect(await loadViewerIsRower(table({ data: { is_rower: true }, error: null }).client, "u-1")).toBe(true);
  expect(await loadViewerIsRower(table({ data: { is_rower: null }, error: null }).client, "u-1")).toBe(true);
  expect(await loadViewerIsRower(table({ data: null, error: { message: "no" } }).client, "u-1")).toBe(true);
});
