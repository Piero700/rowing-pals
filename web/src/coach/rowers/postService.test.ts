import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, test } from "vitest";
import { allPhotos, badgeText, loadPost, loadTestBanner, loadReactions, rankOf, selfiePath, type Post } from "./postService";

/** A client whose one query chain answers with `result` and records every call made on it. */
function client(result: { data?: unknown; error?: unknown }) {
  const calls: [string, unknown[]][] = [];
  const chain: Record<string, unknown> = {};
  for (const name of ["select", "eq", "in", "order", "maybeSingle"]) {
    chain[name] = (...args: unknown[]) => { calls.push([name, args]); return name === "maybeSingle" ? Promise.resolve(result) : chain; };
  }
  // eq on reactions ends the chain without maybeSingle: make the chain awaitable too.
  (chain as { then?: unknown }).then = (resolve: (r: unknown) => void) => resolve(result);
  return { client: { from: () => chain } as unknown as SupabaseClient, calls };
}

/** A client answering each table with its own result. */
function tables(results: Record<string, { data?: unknown; error?: unknown }>) {
  return {
    from: (table: string) => {
      const chain: Record<string, unknown> = {};
      for (const name of ["select", "eq"]) chain[name] = () => chain;
      (chain as { then?: unknown }).then = (resolve: (r: unknown) => void) => resolve(results[table] ?? { data: [], error: null });
      return chain;
    },
  } as unknown as SupabaseClient;
}
const result = (key: string) => ({ data: [{ distance_key: key, distance_m: 2000, time_ms: 425_200, gender_at_time: "female", category_at_time: "novice" }], error: null });

describe("loadTestBanner when the club’s tests can’t be read", () => {
  test("aStandardTestStillGetsItsBanner", async () => {
    const banner = await loadTestBanner(tables({ test_results: result("2k"), club_tests: { data: null, error: { message: "offline" } } }), "s1", "u1", "c1");
    expect(banner?.label).toBe("2k");
  });

  test("aClubTestSaysWhyItCantBeShownInsteadOfVanishing", async () => {
    await expect(loadTestBanner(tables({ test_results: result("club:abc"), club_tests: { data: null, error: { message: "offline" } } }), "s1", "u1", "c1"))
      .rejects.toThrow("offline");
  });

  test("anUnknownKeyWithTheClubTestsReadIsNoBanner", async () => {
    expect(await loadTestBanner(tables({ test_results: result("club:abc"), club_tests: { data: [], error: null } }), "s1", "u1", "c1")).toBeNull();
  });
});

describe("postService", () => {
  test("aPostTheDatabaseReturnsNothingForIsNull", async () => {
    expect(await loadPost(client({ data: null, error: null }).client, "s1")).toBeNull();
  });

  test("theRowNotThereErrorIsNullToo", async () => {
    expect(await loadPost(client({ data: null, error: { code: "PGRST116", message: "0 rows" } }).client, "s1")).toBeNull();
  });

  test("anyOtherErrorIsThrownWithItsMessage", async () => {
    await expect(loadPost(client({ data: null, error: { code: "42501", message: "permission denied" } }).client, "s1")).rejects.toThrow("permission denied");
  });

  test("thePostIsReadByIdAloneWithNoFilterOfOurs", async () => {
    const { client: c, calls } = client({ data: null, error: null });
    await loadPost(c, "s1");
    expect(calls.filter(([n]) => n === "eq")).toEqual([["eq", ["id", "s1"]]]);
  });

  test("selfiePathIsAuthorSlashPostInLowerCase", () => {
    expect(selfiePath("ABC-1", "DEF-2")).toBe("abc-1/def-2.jpg");
  });

  test("theMainPieceIsNamedByTheWorkout", () => {
    expect(badgeText({ label: "main" }, "2k test")).toBe("2K TEST");
    expect(badgeText({ label: "main" }, null)).toBe("MAIN");
    expect(badgeText({ label: "cooldown" }, "UT2")).toBe("COOLDOWN");
  });

  test("photosRunPieceByPieceThenExtrasThenTheSelfie", () => {
    const post = {
      userId: "u1", workoutLabel: "UT2", galleryPaths: ["x.jpg"],
      segments: [
        { label: "warmup", monitorPhotoPath: "a.jpg", screenPhotoPaths: [] },
        { label: "main", monitorPhotoPath: "b.jpg", screenPhotoPaths: ["c.jpg"] },
      ],
    } as unknown as Post;
    expect(allPhotos(post, true, "S1").map((p) => [p.bucket, p.path, p.caption])).toEqual([
      ["monitors", "a.jpg", "WARMUP"], ["monitors", "b.jpg", "UT2 · 1 OF 2"], ["monitors", "c.jpg", "UT2 · 2 OF 2"],
      ["monitors", "x.jpg", null], ["selfies", "u1/s1.jpg", null],
    ]);
    expect(allPhotos(post, false, "S1").some((p) => p.bucket === "selfies")).toBe(false);
  });

  test("rankCountsEachRowersBestOnly", () => {
    const rows = [
      { user_id: "a", distance_m: 2000, time_ms: 430_000 }, { user_id: "a", distance_m: 2000, time_ms: 420_000 },
      { user_id: "b", distance_m: 2000, time_ms: 425_000 }, { user_id: "c", distance_m: 2000, time_ms: 440_000 },
    ];
    expect(rankOf("a", rows, false)).toBe(1);
    expect(rankOf("b", rows, false)).toBe(2);
    expect(rankOf("c", rows, false)).toBe(3);
    expect(rankOf("nobody", rows, false)).toBeNull();
  });

  test("rankOnATimedTestIsByDistanceHighestFirst", () => {
    const rows = [{ user_id: "a", distance_m: 7000, time_ms: 0 }, { user_id: "b", distance_m: 7500, time_ms: 0 }];
    expect(rankOf("a", rows, true)).toBe(2);
  });

  test("reactionsCountByKindCoreFirstThenTheRestByName", async () => {
    const rows = ["wow", "clap", "fire", "fire", "boat", "eyes"].map((kind) => ({ user_id: "u", kind }));
    const reactions = await loadReactions(client({ data: rows, error: null }).client, "s1");
    expect(reactions.map((r) => [r.kind.key, r.count])).toEqual([["fire", 2], ["clap", 1], ["eyes", 1], ["boat", 1], ["wow", 1]]);
  });
});
