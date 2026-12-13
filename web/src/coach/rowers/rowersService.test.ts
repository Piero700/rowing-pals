import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { weightChipText } from "../rules/coachingRules";
import { athleteDetails, photoUrls, rowerPosts, rowerTests } from "./rowersService";

/** A chainable query that records its calls; `.limit` or a page `.range` resolves. */
function query(rows: unknown[], error: unknown = null) {
  const calls: string[] = [];
  const q: Record<string, unknown> = {};
  for (const m of ["select", "eq", "in", "gte", "order", "limit", "neq", "is", "not", "or", "filter", "match"]) {
    q[m] = (...a: unknown[]) => { calls.push(`${m}(${a.join(",")})`); return q; };
  }
  q.range = (from: number, to: number) => Promise.resolve({ data: error ? null : rows.slice(from, to + 1), error });
  q.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: error ? null : rows, error }).then(ok);
  return { q, calls };
}

describe("athleteDetails", () => {
  const client = (data: unknown, error: unknown = null) => {
    const rpc = vi.fn().mockResolvedValue({ data, error });
    return { client: { rpc } as unknown as SupabaseClient, rpc };
  };

  it("bodyweightHiddenForJuniors", async () => {
    const { client: c, rpc } = client([
      { user_id: "adult", birth_date: "2000-03-04", weight_kg: 74 },
      { user_id: "junior", birth_date: "2010-01-01", weight_kg: null },
    ]);
    const details = await athleteDetails(c, ["adult", "junior", "other"]);
    expect(rpc).toHaveBeenCalledWith("coach_athlete_details", { p_users: ["adult", "junior", "other"] });
    expect(details.adult.weightKg).toBe(74);
    expect(weightChipText(details.adult.weightKg)).toBe("74.0 kg");
    // The database withheld it: no weight at all, never 0 kg.
    expect(details.junior.weightKg).toBeNull();
    expect(weightChipText(details.junior.weightKg)).toBeNull();
    expect(details.junior.birthDate).toEqual(new Date(2010, 0, 1));
    // A rower the database says nothing about is simply missing.
    expect(details.other).toBeUndefined();
  });

  it("askingForNobodyCallsNothing", async () => {
    const { client: c, rpc } = client([]);
    expect(await athleteDetails(c, [])).toEqual({});
    expect(rpc).not.toHaveBeenCalled();
  });

  it("showsTheDatabaseMessage", async () => {
    const { client: c } = client(null, { message: "permission denied for function coach_athlete_details" });
    await expect(athleteDetails(c, ["a"])).rejects.toThrow("permission denied for function coach_athlete_details");
  });
});

describe("photoUrls", () => {
  const storage = (result: unknown) => {
    const createSignedUrls = vi.fn(() => (result instanceof Error ? Promise.reject(result) : Promise.resolve(result)));
    const from = vi.fn(() => ({ createSignedUrls }));
    return { client: { storage: { from } } as unknown as SupabaseClient, from, createSignedUrls };
  };

  it("signsInOneRequestFromTheMonitorsBucketForAnHour", async () => {
    const { client, from, createSignedUrls } = storage({
      data: [
        { path: "a.jpg", signedUrl: "https://x/a", error: null },
        { path: "b.jpg", signedUrl: null, error: "Object not found" },
      ],
      error: null,
    });
    const urls = await photoUrls(client, ["a.jpg", "b.jpg"]);
    expect(from).toHaveBeenCalledWith("monitors");
    expect(createSignedUrls).toHaveBeenCalledTimes(1);
    expect(createSignedUrls).toHaveBeenCalledWith(["a.jpg", "b.jpg"], 3600);
    expect([...urls]).toEqual([["a.jpg", "https://x/a"]]);
  });

  it("aFailedRequestLeavesNoPhotosNotNoPage", async () => {
    expect((await photoUrls(storage(new Error("offline")).client, ["a.jpg"])).size).toBe(0);
    expect((await photoUrls(storage({ data: null, error: { message: "no" } }).client, ["a.jpg"])).size).toBe(0);
  });

  it("noPathsMakesNoRequest", async () => {
    const { client, from } = storage({ data: [], error: null });
    expect((await photoUrls(client, [])).size).toBe(0);
    expect(from).not.toHaveBeenCalled();
  });
});

describe("rowerPosts", () => {
  const withSessions = (rows: unknown[], error: unknown = null) => {
    const { q, calls } = query(rows, error);
    const createSignedUrls = vi.fn().mockResolvedValue({
      data: [{ path: "p1.jpg", signedUrl: "https://x/p1", error: null }], error: null,
    });
    const client = { from: vi.fn(() => q), storage: { from: () => ({ createSignedUrls }) } } as unknown as SupabaseClient;
    return { client, calls, createSignedUrls };
  };

  it("noVisibilityOverride", async () => {
    const { client, calls } = withSessions([]);
    await rowerPosts(client, "r1");
    // Exactly the iPhone's read: the rower's posts, newest first, 30. Nothing that names visibility or privacy, so the
    // database's rules (decision 106) decide what this coach sees.
    expect(calls).toEqual([
      "select(id, segments(position, monitor_photo_path))",
      "eq(user_id,r1)",
      "order(posted_at,[object Object])",
      "limit(30)",
    ]);
    expect(calls.join(" ")).not.toMatch(/visib|privat|is_private|neq|not\(|or\(|filter/);
  });

  it("tilesUseTheFirstSegmentsPhoto", async () => {
    const { client, createSignedUrls } = withSessions([
      { id: "s1", segments: [{ position: 2, monitor_photo_path: "p2.jpg" }, { position: 1, monitor_photo_path: "p1.jpg" }] },
      { id: "s2", segments: [] },
    ]);
    expect(await rowerPosts(client, "r1")).toEqual([
      { sessionId: "s1", photoUrl: "https://x/p1" },
      { sessionId: "s2", photoUrl: null },
    ]);
    expect(createSignedUrls).toHaveBeenCalledWith(["p1.jpg"], 3600);
  });

  it("showsTheDatabaseMessage", async () => {
    await expect(rowerPosts(withSessions([], { message: "JWT expired" }).client, "r1")).rejects.toThrow("JWT expired");
  });
});

describe("rowerTests", () => {
  it("readsEveryPageNewestFirst", async () => {
    const rows = Array.from({ length: 1200 }, (_, i) => ({ distance_key: "2k", time_ms: i }));
    const { q, calls } = query(rows);
    const client = { from: () => q } as unknown as SupabaseClient;
    expect(await rowerTests(client, "r1")).toHaveLength(1200);
    expect(calls).toContain("eq(user_id,r1)");
  });

  it("showsTheDatabaseMessage", async () => {
    const { q } = query([], { message: "boom" });
    await expect(rowerTests({ from: () => q } as unknown as SupabaseClient, "r1")).rejects.toThrow("boom");
  });
});
