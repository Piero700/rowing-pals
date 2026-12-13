import type { SupabaseClient } from "@supabase/supabase-js";
import { vi } from "vitest";
import { clubNameIsFree, createClub } from "./clubService";

const clientWith = (rpc: ReturnType<typeof vi.fn>) => ({ rpc }) as unknown as SupabaseClient;

test("createClubSendsDatabaseParameters", async () => {
  const rpc = vi.fn().mockResolvedValue({ data: "club-1", error: null });
  const id = await createClub(clientWith(rpc), { name: "Tyne RC", description: "d", location: "Newcastle", policy: "approval", focus: "All rowing" });
  expect(id).toBe("club-1");
  expect(rpc).toHaveBeenCalledWith("create_club", {
    p_name: "Tyne RC", p_description: "d", p_location: "Newcastle", p_policy: "approval", p_focus: "All rowing",
  });
});

test("createClubThrowsDatabaseError", async () => {
  const rpc = vi.fn().mockResolvedValue({ data: null, error: { message: "Hand over your club first." } });
  await expect(createClub(clientWith(rpc), { name: "A", description: "", location: "", policy: "open", focus: "All rowing" }))
    .rejects.toMatchObject({ message: "Hand over your club first." });
});

test("clubNameIsFreeSendsExcept", async () => {
  const rpc = vi.fn().mockResolvedValue({ data: false, error: null });
  expect(await clubNameIsFree(clientWith(rpc), "Tyne RC", "c-1")).toBe(false);
  expect(rpc).toHaveBeenCalledWith("club_name_is_free", { p_name: "Tyne RC", p_except: "c-1" });
});
