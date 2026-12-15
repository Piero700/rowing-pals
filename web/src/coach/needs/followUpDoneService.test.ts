import type { SupabaseClient } from "@supabase/supabase-js";
import { expect, test, vi } from "vitest";
import { loadFollowUpsDone, setFollowUpsDone } from "./followUpDoneService";

const reading = (answer: { data: unknown; error: unknown }) => {
  const q = { select: () => q, eq: () => q, order: () => q, limit: () => Promise.resolve(answer) };
  return { from: () => q } as unknown as SupabaseClient;
};

test("readsTheTicksByKey", async () => {
  const found = await loadFollowUpsDone(reading({ data: [{ item_key: "k", facts: "0 of 2", done_by: "sam" }], error: null }), "c");
  expect(found).toEqual(new Map([["k", { facts: "0 of 2", doneBy: "sam" }]]));
});

test("noTableYetMeansNothingTickedAndAnyOtherErrorIsThrown", async () => {
  expect(await loadFollowUpsDone(reading({ data: null, error: { code: "PGRST205", message: "no table" } }), "c")).toEqual(new Map());
  await expect(loadFollowUpsDone(reading({ data: null, error: { code: "500", message: "offline" } }), "c")).rejects.toThrow();
});

test("everyLineIsTriedAndAFailureIsThrown", async () => {
  const rpc = vi.fn().mockResolvedValueOnce({ data: null, error: { code: "P0001", message: "Only coaches" } }).mockResolvedValue({ data: null, error: null });
  const lines = [{ key: "a", stamp: "1" }, { key: "b", stamp: "2" }];
  await expect(setFollowUpsDone({ rpc } as unknown as SupabaseClient, "c", lines, true)).rejects.toThrow("Only coaches");
  expect(rpc).toHaveBeenCalledTimes(2);
  expect(rpc).toHaveBeenLastCalledWith("set_follow_up_done", { p_club: "c", p_item_key: "b", p_facts: "2", p_done: true });
});
