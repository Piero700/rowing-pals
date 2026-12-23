import { useCallback, useEffect, useRef, useState } from "react";
import { messageFor } from "@web/auth/authService";
import { readMonitor } from "@/monitor/readMonitor";
import { tellPosts } from "@/lib/postEvents";
import { getSupabase, rowsOf } from "@/lib/supabase";
import { currentViewer } from "@/lib/viewer";
import { clubmatesWhoRow } from "@/post/TagPicker";
import { hasChanges, savePost, type EditedPost } from "./editPost";
import type { TakenPhoto } from "./photoFiles";
import { postSession } from "./postSession";
import { clubTests, openEvents } from "./testService";
import { addPhoto, blocker, MAX_GALLERY, startReview, withClubTests, type Person, type Review } from "./review";
import type { TodaysWorkout } from "./todaysWorkouts";

/** What Log hands to Review: photos (or none, to type it in) and today's workout if it's for that. */
export type ReviewStart = { photos: TakenPhoto[]; selfie: string | null; isLive: boolean; workout: TodaysWorkout | null; editing?: EditedPost };

export function useReview(start: ReviewStart) {
  const [review, setReview] = useState(() => start.editing?.review ?? startReview({ selfie: start.selfie, isLive: start.isLive, typed: start.photos.length === 0, workout: start.workout }));
  const [people, setPeople] = useState<readonly Person[]>(start.editing?.people ?? []);
  const [reading, setReading] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  const [posting, setPosting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const editing = start.editing;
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
    void (async () => {
      const viewer = await currentViewer();
      if (!editing) {
        setReview((r) => ({ ...r, me: viewer.userId }));
        const [tests, events] = await Promise.all([clubTests(viewer.clubId), openEvents(viewer.clubId)]);
        setReview((r) => ({ ...withClubTests(r, tests), events }));
      }
      const partners = await turnPartners(viewer.userId, viewer.followingIds);
      setPeople((known) => [...partners, ...known.filter((person) => !partners.some((other) => other.id === person.id))]);
      // Without these the session can still be posted, just not as a club test or in turns.
    })().catch(() => undefined);
  }, [editing, read, start]);

  const canPost = blocker(review) === null && reading === 0 && posting === null;
  /** Posts it, or saves a post being edited; true once that's done. */
  const post = async (): Promise<boolean> => {
    if (!canPost) return false;
    setError(null);
    setPosting(editing ? "Saving…" : "Posting…");
    try {
      if (editing) {
        await savePost(getSupabase(), editing, review, setPosting);
        tellPosts({ kind: "corrected", id: editing.id });
        return true;
      }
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
  const isChanged = editing !== undefined && (reading > 0 || hasChanges(editing.review, review));
  return { review, change, isChanged, read, reading: reading > 0, note, people, posting, error, canPost, post };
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
