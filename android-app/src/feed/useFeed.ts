import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { messageFor } from "@web/auth/authService";
import { photoUrls, selfiePath } from "@/lib/photos";
import { usePostEvents } from "@/lib/postEvents";
import { getSupabase } from "@/lib/supabase";
import { currentViewer, forgetViewer, type Viewer } from "@/lib/viewer";
import { liveAnnouncements, loadPosts, loadStreaks, loadTags, PAGE, peopleIn, pendingClub, readOnlyAmong, setReaction, type Announcement, type Scope } from "./feedService";
import { loadTopCards, NO_CARDS } from "./loadTopCards";
import { photosOf, type Post, type Tag } from "./post";
import { withReaction } from "./reactions";

export type FeedExtras = { photos: ReadonlyMap<string, string>; selfies: ReadonlyMap<string, string>; streaks: ReadonlyMap<string, number>; tags: readonly Tag[]; readOnly: ReadonlySet<string> };
const NO_EXTRAS: FeedExtras = { photos: new Map(), selfies: new Map(), streaks: new Map(), tags: [], readOnly: new Set() };

async function extrasFor(posts: readonly Post[], viewer: Viewer): Promise<FeedExtras> {
  const client = getSupabase();
  const ids = posts.map((post) => post.id);
  // Each of these can fail on its own without taking the posts away.
  const [photos, selfies, streaks, tags, readOnly] = await Promise.all([
    photoUrls("monitors", posts.flatMap(photosOf)).catch(() => NO_EXTRAS.photos),
    photoUrls("selfies", posts.map((post) => selfiePath(post.user_id, post.id))).catch(() => NO_EXTRAS.selfies),
    loadStreaks(client, [...new Set(posts.map((post) => post.user_id))]).catch(() => NO_EXTRAS.streaks),
    loadTags(client, ids).catch(() => NO_EXTRAS.tags),
    readOnlyAmong(client, viewer, ids),
  ]);
  return { photos, selfies, streaks, tags, readOnly };
}
const joined = (a: FeedExtras, b: FeedExtras): FeedExtras => ({
  photos: new Map([...a.photos, ...b.photos]), selfies: new Map([...a.selfies, ...b.selfies]), streaks: new Map([...a.streaks, ...b.streaks]),
  tags: [...a.tags, ...b.tags], readOnly: new Set([...a.readOnly, ...b.readOnly]),
});

export function useFeed(scope: Scope) {
  const [viewer, setViewer] = useState<Viewer | null>(null);
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [extras, setExtras] = useState(NO_EXTRAS);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [cards, setCards] = useState(NO_CARDS);
  const [waitingFor, setWaitingFor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [more, setMore] = useState<"none" | "ready" | "loading">("none");
  /** The newest load; an older one that comes back late is dropped. */
  const newest = useRef(0);

  const load = useCallback(async () => {
    const mine = ++newest.current;
    try {
      const client = getSupabase();
      const who = await currentViewer();
      const [page, notices, pending] = await Promise.all([
        loadPosts(client, peopleIn(scope, who), 0),
        liveAnnouncements(client, who.clubId).catch(() => null),
        who.clubId ? null : pendingClub(client, who.userId),
      ]);
      if (mine !== newest.current) return;
      setViewer(who);
      setPosts(page);
      if (notices) setAnnouncements(notices);
      setWaitingFor(pending);
      setMore(page.length === PAGE ? "ready" : "none");
      setError(null);
      const found = await extrasFor(page, who);
      if (mine === newest.current) setExtras(found);
    } catch (e) {
      if (mine === newest.current) setError(messageFor(e));
    }
  }, [scope]);

  useEffect(() => {
    setPosts(null);
    void load();
  }, [load]);

  /** What's above the posts is the same for both scopes, so changing scope doesn't ask for it again. */
  const heldCards = useRef(NO_CARDS);
  const loadCards = useCallback(async () => {
    const found = await loadTopCards(heldCards.current).catch(() => null);
    if (!found) return;
    heldCards.current = found;
    setCards(found);
  }, []);
  useEffect(() => {
    void loadCards();
    // Coming back to the app may be on a new day, with another workout or boat.
    const back = AppState.addEventListener("change", (state) => {
      if (state === "active") void loadCards();
    });
    return () => back.remove();
  }, [loadCards]);

  const refresh = useCallback(async () => {
    forgetViewer();
    await Promise.all([load(), loadCards()]);
  }, [load, loadCards]);

  const loadMore = async () => {
    if (more !== "ready" || !posts || !viewer) return;
    const mine = newest.current;
    setMore("loading");
    try {
      const page = await loadPosts(getSupabase(), peopleIn(scope, viewer), posts.length);
      if (mine !== newest.current) return;
      const known = new Set(posts.map((post) => post.id));
      setPosts([...posts, ...page.filter((post) => !known.has(post.id))]);
      setMore(page.length === PAGE ? "ready" : "none");
      const found = await extrasFor(page, viewer);
      if (mine === newest.current) setExtras((held) => joined(held, found));
    } catch {
      if (mine === newest.current) setMore("ready");
    }
  };

  const change = (id: string, values: (post: Post) => Partial<Post>) =>
    setPosts((held) => held?.map((post) => (post.id === id ? { ...post, ...values(post) } : post)) ?? null);

  const react = async (id: string, kind: string) => {
    if (!viewer) return;
    const on = !posts?.find((post) => post.id === id)?.reactions.some((row) => row.kind === kind && row.user_id === viewer.userId);
    const put = (value: boolean) => change(id, (post) => ({ reactions: withReaction(post.reactions, kind, viewer.userId, value) }));
    put(on);
    try {
      await setReaction(getSupabase(), id, viewer.userId, kind, on);
    } catch (e) {
      put(!on);
      setError(messageFor(e));
    }
  };

  usePostEvents((event) => {
    if (event.kind === "deleted") setPosts((held) => held?.filter((post) => post.id !== event.id) ?? null);
    else if (event.kind === "comments") change(event.id, () => ({ comments: [{ count: event.count }] }));
    else void refresh();
  });

  return { viewer, posts, extras, announcements, cards, waitingFor, error, isLoadingMore: more === "loading", refresh, loadMore, react };
}
