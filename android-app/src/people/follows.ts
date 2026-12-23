import type { SupabaseClient } from "@supabase/supabase-js";
import { rowsOf } from "@/lib/supabase";
import { currentViewer, forgetViewer } from "@/lib/viewer";

export type FollowState = "none" | "requested" | "following";

/** What the signed-in person is to someone else. */
export async function followState(client: SupabaseClient, target: string): Promise<FollowState> {
  const { userId } = await currentViewer();
  const rows = rowsOf<{ status: string }[]>(await client.from("follows").select("status").eq("follower_id", userId).eq("followee_id", target));
  if (rows.length === 0) return "none";
  return rows[0].status === "accepted" ? "following" : "requested";
}

export async function followsMe(client: SupabaseClient, target: string): Promise<boolean> {
  const { userId } = await currentViewer();
  return rowsOf<unknown[]>(await client.from("follows").select("status").eq("follower_id", target).eq("followee_id", userId).eq("status", "accepted")).length > 0;
}

/** Follows someone. A private account answers "requested" until they accept. */
export async function follow(client: SupabaseClient, target: string): Promise<FollowState> {
  const { userId } = await currentViewer();
  const { error } = await client.from("follows").insert({ follower_id: userId, followee_id: target });
  if (error) throw error;
  forgetViewer();
  return followState(client, target);
}

export async function unfollow(client: SupabaseClient, target: string): Promise<void> {
  const { userId } = await currentViewer();
  const { error } = await client.from("follows").delete().eq("follower_id", userId).eq("followee_id", target);
  if (error) throw error;
  forgetViewer();
}
