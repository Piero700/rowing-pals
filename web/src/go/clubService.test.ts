import { expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { loadWaterFlag, reportDamage, safeUrl, waterText } from "./clubService";

function clubs(result: unknown) {
  const c: Record<string, unknown> = {};
  c.select = () => c;
  c.eq = () => c;
  c.maybeSingle = () => Promise.resolve(result);
  return { from: () => c } as unknown as SupabaseClient;
}

it("theWaterFlagInWords", async () => {
  expect(waterText({ flag: "amber", note: "crews of 8 and 4 only" })).toBe("Water: Amber · crews of 8 and 4 only");
  expect(waterText({ flag: "green", note: null })).toBe("Water: Green");
  expect(await loadWaterFlag(clubs({ data: { water_flag: "red", water_note: " " }, error: null }), "c1")).toEqual({ flag: "red", note: null });
  expect(await loadWaterFlag(clubs({ data: { water_flag: null }, error: null }), "c1")).toBeNull();
  expect(await loadWaterFlag(clubs({ data: null, error: { code: "42703" } }), "c1")).toBeNull();
});

it("opensOnlyWebLinks", () => {
  expect(safeUrl("https://example.org/a")).toBe("https://example.org/a");
  expect(safeUrl("javascript:alert(1)")).toBeNull();
});

it("uploadsThePhotoToTheirOwnFolderThenReports", async () => {
  const upload = vi.fn().mockResolvedValue({ error: null });
  const remove = vi.fn();
  const rpc = vi.fn().mockResolvedValue({ error: null });
  const client = { storage: { from: () => ({ upload, remove }) }, rpc } as unknown as SupabaseClient;
  await reportDamage(client, { id: "u1" }, { itemId: "b1", what: " rigger loose ", photo: new Blob(["x"]) }, () => 5);
  expect(upload).toHaveBeenCalledWith("u1/damage-5.jpg", expect.any(Blob), { contentType: "image/jpeg" });
  expect(rpc).toHaveBeenCalledWith("report_damage", { p_item: "b1", p_what: "rigger loose", p_photo_path: "u1/damage-5.jpg", p_practice: null });
  expect(remove).not.toHaveBeenCalled();
});

it("removesThePhotoWhenTheReportFails", async () => {
  const remove = vi.fn().mockResolvedValue({ error: null });
  const rpc = vi.fn().mockResolvedValue({ error: { code: "P0001", message: "That boat isn’t in your club." } });
  const client = { storage: { from: () => ({ upload: vi.fn().mockResolvedValue({ error: null }), remove }) }, rpc } as unknown as SupabaseClient;
  await expect(reportDamage(client, { id: "u1" }, { itemId: "b1", what: "x", photo: new Blob(["x"]) }, () => 5)).rejects.toMatchObject({ code: "P0001" });
  expect(remove).toHaveBeenCalledWith(["u1/damage-5.jpg"]);
});

it("reportsWithoutAPhoto", async () => {
  const rpc = vi.fn().mockResolvedValue({ error: null });
  await reportDamage({ rpc } as unknown as SupabaseClient, { id: "u1" }, { itemId: "b1", what: "x", photo: null });
  expect(rpc).toHaveBeenCalledWith("report_damage", { p_item: "b1", p_what: "x", p_photo_path: null, p_practice: null });
});
