// The coach's own profile (SettingsViewModel.load/save, AvatarService, AvatarStore): name and picture. Nothing here is
// the web's own rule: the writes are the iPhone's (a `profiles` update that must touch a row; a picture in the private
// `avatars` bucket under the user's own folder, its path in `profiles.avatar_path`).

import type { SupabaseClient } from "@supabase/supabase-js";

export const avatarsBucket = "avatars";
/** Signed picture links last an hour, as the iPhone's. */
export const avatarUrlSeconds = 3600;

export interface MyProfile {
  id: string;
  displayName: string;
  username: string | null;
  avatarPath: string | null;
}

/** A database error as a plain Error carrying its message unchanged. */
function failure(error: unknown, fallback: string): Error {
  if (error instanceof Error) return error;
  const message = (error as { message?: unknown } | null)?.message;
  return new Error(typeof message === "string" && message ? message : fallback);
}

async function myId(client: SupabaseClient): Promise<string> {
  const { data, error } = await client.auth.getSession();
  if (error) throw failure(error, "Couldn’t read your sign-in.");
  const id = data.session?.user.id;
  if (!id) throw new Error("Not signed in.");
  return id;
}

export async function loadMyProfile(client: SupabaseClient): Promise<MyProfile> {
  const id = await myId(client);
  const { data, error } = await client.from("profiles").select("id, display_name, username, avatar_path").eq("id", id).single();
  if (error) throw failure(error, "Couldn’t load your profile.");
  const row = data as { id: string; display_name: string | null; username: string | null; avatar_path: string | null };
  return { id: row.id, displayName: row.display_name ?? "", username: row.username, avatarPath: row.avatar_path };
}

/** A link to show the picture, or null when there is none or it can't be signed (the initial shows instead). */
export async function avatarUrl(client: SupabaseClient, path: string | null): Promise<string | null> {
  if (!path) return null;
  try {
    const { data, error } = await client.storage.from(avatarsBucket).createSignedUrl(path, avatarUrlSeconds);
    return error || !data ? null : data.signedUrl;
  } catch {
    return null;
  }
}

/** Saves the name. `.select()` hands back the rows touched, so an update the database filtered out is told, not silent. */
export async function saveDisplayName(client: SupabaseClient, id: string, name: string): Promise<void> {
  const { data, error } = await client.from("profiles").update({ display_name: name.trim() }).eq("id", id).select();
  if (error) throw failure(error, "Couldn’t save your name.");
  if (!data || data.length === 0) throw new Error("Nothing was saved — this account may not have a profile row yet. Try signing out and back in.");
}

async function setPath(client: SupabaseClient, id: string, path: string | null): Promise<void> {
  const { data, error } = await client.from("profiles").update({ avatar_path: path }).eq("id", id).select();
  if (error) throw failure(error, "Couldn’t save your photo.");
  if (!data || data.length === 0) throw new Error("Nothing was saved — this account may not have a profile row yet. Try signing out and back in.");
}

async function removeFile(client: SupabaseClient, path: string | null): Promise<void> {
  if (!path) return;
  try {
    await client.storage.from(avatarsBucket).remove([path]);
  } catch {
    /* an old file left behind is not worth an error */
  }
}

/** Uploads the picture under a fresh name in the user's own folder, points the profile at it, then removes the old file. Returns the new path. */
export async function setAvatar(client: SupabaseClient, profile: Pick<MyProfile, "id" | "avatarPath">, jpeg: Blob, now: () => number = Date.now): Promise<string> {
  const path = `${profile.id.toLowerCase()}/avatar-${Math.floor(now() / 1000)}.jpg`;
  const { error } = await client.storage.from(avatarsBucket).upload(path, jpeg, { contentType: "image/jpeg" });
  if (error) throw failure(error, "Couldn’t upload your photo.");
  await setPath(client, profile.id, path);
  if (profile.avatarPath && profile.avatarPath !== path) await removeFile(client, profile.avatarPath);
  return path;
}

export async function removeAvatar(client: SupabaseClient, profile: Pick<MyProfile, "id" | "avatarPath">): Promise<void> {
  await setPath(client, profile.id, null);
  await removeFile(client, profile.avatarPath);
}
