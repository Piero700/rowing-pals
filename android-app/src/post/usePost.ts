import { useCallback, useEffect, useState } from "react";
import { messageFor } from "@web/auth/authService";
import { loadStreaks, loadTags, readOnlyAmong, setReaction } from "@/feed/feedService";
import { photosOf, type Tag } from "@/feed/post";
import { withReaction, type ReactionRow } from "@/feed/reactions";
import { photoUrls, selfiePath } from "@/lib/photos";
import { tellPosts, usePostEvents } from "@/lib/postEvents";
import { getSupabase, rowsOf } from "@/lib/supabase";
import { currentViewer } from "@/lib/viewer";
import { follow, followsMe, followState, unfollow, type FollowState } from "@/people/follows";
import { loadPost, loadTestBanner, postedForYouBy, type PostDetail, type TestBanner } from "./postService";

export type LoadedPost = {
  post: PostDetail; me: string; isMine: boolean; photos: ReadonlyMap<string, string>; selfie: string | null; streak: number; tags: Tag[]; reactions: ReactionRow[];
  banner: TestBanner | null; follow: FollowState; followsMe: boolean; canInteract: boolean; postedBy: string | null;
};

export function usePost(id: string) {
  const [loaded, setLoaded] = useState<LoadedPost | null>(null);
  const [gone, setGone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const change = (values: Partial<LoadedPost>) => setLoaded((held) => held && { ...held, ...values });

  const load = useCallback(async () => {
    try {
      const client = getSupabase();
      const [viewer, post] = await Promise.all([currentViewer(), loadPost(client, id)]);
      if (!post) return setGone(true);
      const isMine = post.user_id === viewer.userId;
      const author = post.user_id;
      const selfie = selfiePath(author, id);
      const [photos, selfies, streaks, tags, reactions, banner, state, back, readOnly, postedBy] = await Promise.all([
        photoUrls("monitors", photosOf(post)),
        photoUrls("selfies", [selfie]),
        loadStreaks(client, [author]).catch(() => new Map<string, number>()),
        loadTags(client, [id]).catch(() => []),
        client.from("reactions").select("kind, user_id").eq("session_id", id).then((answer) => rowsOf<ReactionRow[]>(answer)),
        loadTestBanner(client, id, author).catch(() => null),
        isMine ? "none" as const : followState(client, author),
        isMine ? false : followsMe(client, author),
        isMine ? new Set<string>() : readOnlyAmong(client, viewer, [id]),
        isMine ? postedForYouBy(client, id, viewer.userId) : null,
      ]);
      setLoaded({ post, me: viewer.userId, isMine, photos, selfie: selfies.get(selfie) ?? null, streak: streaks.get(author) ?? 0, tags, reactions, banner, follow: state, followsMe: back, canInteract: !readOnly.has(id), postedBy });
      setError(null);
    } catch (e) {
      setError(messageFor(e));
    }
  }, [id]);
  useEffect(() => void load(), [load]);
  usePostEvents((event) => {
    if (event.kind === "corrected" && event.id === id) void load();
  });

  const react = async (kind: string) => {
    if (!loaded) return;
    const on = !loaded.reactions.some((row) => row.kind === kind && row.user_id === loaded.me);
    const put = (value: boolean) => setLoaded((held) => held && { ...held, reactions: withReaction(held.reactions, kind, held.me, value) });
    put(on);
    try {
      await setReaction(getSupabase(), id, loaded.me, kind, on);
    } catch (e) {
      put(!on);
      setError(messageFor(e));
    }
  };
  const toggleFollow = async () => {
    if (!loaded) return;
    try {
      if (loaded.follow === "none") change({ follow: await follow(getSupabase(), loaded.post.user_id) });
      else {
        await unfollow(getSupabase(), loaded.post.user_id);
        change({ follow: "none" });
      }
    } catch (e) {
      setError(messageFor(e));
    }
  };
  const reloadTags = async () => {
    change({ tags: await loadTags(getSupabase(), [id]) });
    tellPosts({ kind: "tagged", id });
  };
  const markPrivate = (is_private: boolean) => setLoaded((held) => held && { ...held, post: { ...held.post, is_private } });
  return { loaded, gone, error, load, react, toggleFollow, reloadTags, markPrivate };
}
