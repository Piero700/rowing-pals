import { useCallback, useEffect, useRef, useState } from "react";
import { messageFor } from "@web/auth/authService";
import { readMonitor } from "@/monitor/readMonitor";
import { tellPosts } from "@/lib/postEvents";
import { getSupabase, rowsOf } from "@/lib/supabase";
import { currentViewer } from "@/lib/viewer";
import { clubmatesWhoRow } from "@/post/TagPicker";
import { clubTest, sortTests, type ClubTestRow, type ErgEvent } from "./tests";
import type { TakenPhoto } from "./photoFiles";
import { postSession } from "./postSession";
import { addPhoto, blocker, MAX_GALLERY, startReview, withClubTests, type Person, type Review } from "./review";
import type { TodaysWorkout } from "./todaysWorkouts";

/** What Log hands to Review: photos (or none, to type it in) and today's workout if it's for that. */
export type ReviewStart = { photos: TakenPhoto[]; selfie: string | null; isLive: boolean; workout: TodaysWorkout | null };
const EVENT_GRACE_MS = 6 * 3_600_000;

export function useReview(start: ReviewStart) {
  const [review, setReview] = useState(() => startReview({ selfie: start.selfie, isLive: start.isLive, typed: start.photos.length === 0, workout: start.workout }));
  const [people, setPeople] = useState<Person[]>([]);
  const [reading, setReading] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  const [posting, setPosting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const queue = useRef(Promise.resolve());
  const change = useCallback((edit: (review: Review) => Review) => setReview(edit), []);

  /** Reads photos one after another, in the order chosen, so joining screens works the same every time. */
  const read = useCallback((photos: readonly TakenPhoto[], firstIsPiece = false) => {
    setReading((count) => count + photos.length);
    setNote(null);
    for (const [index, { uri, takenAt }] of photos.entries()) {
      queue.current = queue.current.then(async () => {
        const fields = await readMonitor(uri);
        setReview((r) => {
          const next = addPhoto(r, { uri }, fields, takenAt, firstIsPiece && index === 0);
          if (next === r) setNote(`A post can hold ${MAX_GALLERY} other photos, so the rest weren’t added.`);
          return next;
        });
        setReading((count) => count - 1);
      });
    }
  }, []);

  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (start.photos.length > 0) read(start.photos, true);
    const client = getSupabase();
    void (async () => {
      const viewer = await currentViewer();
      setReview((r) => ({ ...r, me: viewer.userId }));
      if (viewer.clubId) {
        const now = Date.now();
        const [tests, events] = await Promise.all([
          client.from("club_tests").select("id, label, distance_m, duration_ms").eq("club_id", viewer.clubId),
          client.from("erg_events").select("*").eq("club_id", viewer.clubId).lte("starts_at", new Date(now).toISOString()).gte("ends_at", new Date(now - EVENT_GRACE_MS).toISOString()).order("starts_at"),
        ]);
        setReview((r) => ({ ...withClubTests(r, sortTests(((tests.data ?? []) as ClubTestRow[]).map(clubTest))), events: (events.data ?? []) as ErgEvent[] }));
      }
      setPeople(await turnPartners(viewer.userId, viewer.followingIds));
      // Without these the session can still be posted, just not as a club test or in turns.
    })().catch(() => undefined);
  }, [read, start]);

  const canPost = blocker(review) === null && reading === 0 && posting === null;
  /** Posts it; true once it's up. */
  const post = async (): Promise<boolean> => {
    if (!canPost) return false;
    setError(null);
    setPosting("Posting…");
    try {
      const id = await postSession(getSupabase(), review, setPosting);
      tellPosts({ kind: "posted", id });
      return true;
    } catch (e) {
      setError(messageFor(e));
      return false;
    } finally {
      setPosting(null);
    }
  };
  return { review, change, read, reading: reading > 0, note, people, posting, error, canPost, post };
}

/** Clubmates who row, and friends: people you follow who follow you back. */
async function turnPartners(me: string, following: readonly string[]): Promise<Person[]> {
  const [mates, friends] = await Promise.all([clubmatesWhoRow(), friendsAmong(me, following)]);
  const all = new Map([...friends, ...mates].map((person) => [person.id, person.display_name]));
  all.delete(me);
  return [...all].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
}

async function friendsAmong(me: string, following: readonly string[]): Promise<{ id: string; display_name: string }[]> {
  if (following.length === 0) return [];
  const client = getSupabase();
  const back = rowsOf<{ follower_id: string }[]>(await client.from("follows").select("follower_id").eq("followee_id", me).eq("status", "accepted").in("follower_id", following));
  return rowsOf(await client.from("profiles").select("id, display_name").in("id", back.map((row) => row.follower_id)));
}
