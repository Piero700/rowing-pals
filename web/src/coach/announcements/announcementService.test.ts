import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { at } from "../rules/testFixtures";
import { deleteAnnouncement, loadAnnouncements, loadAuthorNames, postAnnouncement, updateAnnouncement } from "./announcementService";

const when = at(2026, 12, 20, 18, 20);

function rpcClient(error: unknown = null) {
  const rpc = vi.fn().mockResolvedValue({ data: "a-new", error });
  return { client: { rpc } as unknown as SupabaseClient, rpc };
}

describe("announcementService", () => {
  it("postSendsTheIPhonesParameters", async () => {
    const { client, rpc } = rpcClient();
    const id = await postAnnouncement(client, { heading: "  Kit order  ", message: "  by Friday ", expiresAt: when }, true);
    expect(id).toBe("a-new");
    expect(rpc).toHaveBeenCalledWith("post_announcement", {
      p_heading: "Kit order", p_message: "by Friday", p_expires_at: "2026-12-20T18:20:00Z", p_alert: true,
    });
  });

  it("anEmptyMessageIsSentAsNull", async () => {
    const { client, rpc } = rpcClient();
    await postAnnouncement(client, { heading: "Kit", message: "   ", expiresAt: when }, false);
    expect(rpc.mock.calls[0][1]).toMatchObject({ p_message: null, p_alert: false });
  });

  it("updateSendsNoAlert", async () => {
    const { client, rpc } = rpcClient();
    await updateAnnouncement(client, "a-1", { heading: "Kit", message: "", expiresAt: when });
    expect(rpc).toHaveBeenCalledWith("update_announcement", {
      p_announcement: "a-1", p_heading: "Kit", p_message: null, p_expires_at: "2026-12-20T18:20:00Z",
    });
    expect(Object.keys(rpc.mock.calls[0][1])).not.toContain("p_alert");
  });

  it("deleteCallsTheFunction", async () => {
    const { client, rpc } = rpcClient();
    await deleteAnnouncement(client, "a-1");
    expect(rpc).toHaveBeenCalledWith("delete_announcement", { p_announcement: "a-1" });
  });

  it("aDatabaseErrorKeepsItsMessage", async () => {
    const { client } = rpcClient({ message: "Only your club’s coaches and owners can change announcements." });
    await expect(updateAnnouncement(client, "a-1", { heading: "Kit", message: "", expiresAt: when }))
      .rejects.toThrow("Only your club’s coaches and owners can change announcements.");
  });

  it("loadsTheClubsAnnouncementsSinceNewestFirst", async () => {
    const calls: Array<[string, unknown[]]> = [];
    const q: Record<string, unknown> = {};
    for (const name of ["select", "eq", "gte"]) q[name] = (...a: unknown[]) => { calls.push([name, a]); return q; };
    q.order = (...a: unknown[]) => {
      calls.push(["order", a]);
      return Promise.resolve({
        data: [{ id: "a-1", club_id: "c-1", heading: "Kit", message: null, expires_at: "2026-12-21T10:00:00Z", created_by: "u-1", created_at: "2026-12-20T09:00:00Z" }],
        error: null,
      });
    };
    const client = { from: (t: string) => { calls.push(["from", [t]]); return q; } } as unknown as SupabaseClient;
    const rows = await loadAnnouncements(client, "c-1", at(2026, 12, 1));
    expect(rows).toEqual([{ id: "a-1", clubId: "c-1", heading: "Kit", message: null, expiresAt: new Date("2026-12-21T10:00:00Z"), createdBy: "u-1", createdAt: new Date("2026-12-20T09:00:00Z") }]);
    expect(calls).toContainEqual(["from", ["announcements"]]);
    expect(calls).toContainEqual(["eq", ["club_id", "c-1"]]);
    expect(calls).toContainEqual(["gte", ["expires_at", "2026-12-01T00:00:00Z"]]);
    expect(calls).toContainEqual(["order", ["created_at", { ascending: false }]]);
  });

  it("readsAuthorNamesAndSkipsTheCallWhenThereAreNone", async () => {
    const inFn = vi.fn().mockResolvedValue({ data: [{ id: "u-1", display_name: "Sarah Lin" }], error: null });
    const client = { from: () => ({ select: () => ({ in: inFn }) }) } as unknown as SupabaseClient;
    expect(await loadAuthorNames(client, ["u-1", "u-1"])).toEqual({ "u-1": "Sarah Lin" });
    expect(inFn).toHaveBeenCalledWith("id", ["u-1"]);
    expect(await loadAuthorNames(client, [])).toEqual({});
    expect(inFn).toHaveBeenCalledTimes(1);
  });
});
