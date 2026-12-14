import { describe, expect, it, vi } from "vitest";
import { avatarUrl, loadMyProfile, removeAvatar, saveDisplayName, setAvatar } from "./profileService";

function fake(opts: { updateData?: unknown[]; updateError?: unknown; uploadError?: unknown } = {}) {
  const calls: string[] = [];
  const update = vi.fn((values: unknown) => {
    calls.push(`update ${JSON.stringify(values)}`);
    return { eq: () => ({ select: () => Promise.resolve({ data: opts.updateData ?? [{ id: "u-1" }], error: opts.updateError ?? null }) }) };
  });
  const upload = vi.fn((path: string) => {
    calls.push(`upload ${path}`);
    return Promise.resolve({ error: opts.uploadError ?? null });
  });
  const remove = vi.fn((paths: string[]) => {
    calls.push(`remove ${paths.join(",")}`);
    return Promise.resolve({ error: null });
  });
  const client = {
    auth: { getSession: () => Promise.resolve({ data: { session: { user: { id: "U-1" } } }, error: null }) },
    from: () => ({
      update,
      select: () => ({ eq: () => ({ single: () => Promise.resolve({ data: { id: "u-1", display_name: "Sam", username: "sam", avatar_path: "u-1/old.jpg" }, error: null }) }) }),
    }),
    storage: { from: (bucket: string) => ({ upload, remove, createSignedUrl: () => Promise.resolve({ data: { signedUrl: `https://s/${bucket}` }, error: null }) }) },
  } as never;
  return { client, calls, update };
}

describe("profileService", () => {
  it("readsMyProfile", async () => {
    expect(await loadMyProfile(fake().client)).toEqual({ id: "u-1", displayName: "Sam", username: "sam", avatarPath: "u-1/old.jpg" });
  });
  it("savesATrimmedName", async () => {
    const f = fake();
    await saveDisplayName(f.client, "u-1", "  Sam R ");
    expect(f.calls).toEqual(['update {"display_name":"Sam R"}']);
  });
  it("anUpdateThatTouchedNothingIsAnError", async () => {
    await expect(saveDisplayName(fake({ updateData: [] }).client, "u-1", "Sam")).rejects.toThrow(/Nothing was saved/);
  });
  it("databaseWordsComeThroughUnchanged", async () => {
    await expect(saveDisplayName(fake({ updateError: { message: "row-level security" } }).client, "u-1", "Sam")).rejects.toThrow("row-level security");
  });
  it("uploadsUnderTheOwnFolderPointsTheProfileAndRemovesTheOldFile", async () => {
    const f = fake();
    const path = await setAvatar(f.client, { id: "U-1", avatarPath: "u-1/old.jpg" }, new Blob(["x"]), () => 1_700_000_000_999);
    expect(path).toBe("u-1/avatar-1700000000.jpg");
    expect(f.calls).toEqual(["upload u-1/avatar-1700000000.jpg", 'update {"avatar_path":"u-1/avatar-1700000000.jpg"}', "remove u-1/old.jpg"]);
  });
  it("aFailedUploadLeavesTheProfileAlone", async () => {
    const f = fake({ uploadError: { message: "too large" } });
    await expect(setAvatar(f.client, { id: "u-1", avatarPath: null }, new Blob(["x"]))).rejects.toThrow("too large");
    expect(f.update).not.toHaveBeenCalled();
  });
  it("removingClearsThePathThenTheFile", async () => {
    const f = fake();
    await removeAvatar(f.client, { id: "u-1", avatarPath: "u-1/old.jpg" });
    expect(f.calls).toEqual(['update {"avatar_path":null}', "remove u-1/old.jpg"]);
  });
  it("noPathMeansNoLink", async () => {
    expect(await avatarUrl(fake().client, null)).toBeNull();
    expect(await avatarUrl(fake().client, "u-1/a.jpg")).toBe("https://s/avatars");
  });
});
