import type { SupabaseClient } from "@supabase/supabase-js";
import { vi } from "vitest";
import { at } from "../rules/testFixtures";
import { deleteErgEvent, loadBoard, saveErgEvent } from "./ergEventService";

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
