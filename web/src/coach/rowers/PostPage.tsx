import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { getSupabase } from "../../lib/supabase";
import { links } from "../calendar/calendarLinks";
import { durationMsText } from "../rules/coachingRules";
import { fastest, ordinal, postedAgoLabel, postedLabel, splitTenthsText, type FeedRep } from "../rules/feedRep";
import { fullDay, metresText } from "./pbHistory";
import { PhotoViewer, PostPhotoPager } from "./PostPhotos";
import { RowerAvatar } from "./RowerAvatar";
import {
  allPhotos, badgeText, isReadOnlyForCoach, loadComments, loadPost, loadReactions, loadTags, loadTestBanner, postPhotoUrls, selfiePath,
  type Post, type PostComment, type PostSegment, type ReactionCount, type TestBanner, type TrainedWith,
} from "./postService";

interface Loaded {
  post: Post;
  urls: ReadonlyMap<string, string>;
  banner: TestBanner | null;
  reactions: ReactionCount[];
  comments: PostComment[] | null;
  tags: TrainedWith[];
  readOnly: boolean;
  bannerFailed: boolean;
}

const message = (e: unknown) => (e instanceof Error ? e.message : "");
/** How many of the newest comments show before "View all". */
const COMMENTS_SHOWN = 3;

/** One rower's post, as their coach sees it (PostDetailView; read-only): the photos, then if it was a test its result and
 *  rank, the session total, the split breakdown with each interval's reps, the reactions, the caption, who they trained
 *  with and the comments. A coach can't react, comment, follow, report or edit here, so none of those are offered. The post
 *  is read with no filter of ours; if the database hides it, the page says it isn’t available. */
export function PostPage({ rowerId, sessionId, clubId, client, now }: { rowerId: string; sessionId: string; clubId: string; client?: SupabaseClient; now?: Date }) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [open, setOpen] = useState<number | null>(null);
  const [breakdown, setBreakdown] = useState(true);
  const [allComments, setAllComments] = useState(false);

  useEffect(() => {
    let current = true;
    setLoaded(null);
    setUnavailable(false);
    setError(null);
    setOpen(null);
    (async () => {
      try {
        const supabase = client ?? getSupabase();
        const post = await loadPost(supabase, sessionId);
        if (!current) return;
        if (post === null) {
          setUnavailable(true);
          return;
        }
        // The rest is read together; the banner, reactions, comments and tags each leave out only their own part.
        let bannerFailed = false;
        const [urls, banner, reactions, comments, tags, readOnly] = await Promise.all([
          postPhotoUrls(supabase, post, sessionId),
          loadTestBanner(supabase, sessionId, post.userId, clubId).catch(() => {
            bannerFailed = true;
            return null;
          }),
          loadReactions(supabase, sessionId).catch(() => []),
          loadComments(supabase, sessionId).catch(() => null),
          loadTags(supabase, sessionId),
          isReadOnlyForCoach(supabase, sessionId),
        ]);
        if (current) setLoaded({ post, urls, banner, reactions, comments, tags, readOnly, bannerFailed });
      } catch (e) {
        if (current) setError(message(e));
      }
    })();
    return () => {
      current = false;
    };
  }, [client, clubId, sessionId, tries]);

  const photos = useMemo(() => {
    if (!loaded) return [];
    const hasSelfie = loaded.urls.has(`selfies/${selfiePath(loaded.post.userId, sessionId)}`);
    return allPhotos(loaded.post, hasSelfie, sessionId);
  }, [loaded, sessionId]);

  const back = <Link className="cal-head-button" to={links.rower(rowerId)}>Back to rower</Link>;
  if (unavailable) {
    return <article className="po-page"><div className="pb-head">{back}</div><p className="rp-card rc-empty" role="alert">This post isn’t available.</p></article>;
  }
  if (error) {
    return (
      <article className="po-page">
        <div className="pb-head">{back}</div>
        <div className="cal-error-row">
          <p className="cal-error" role="alert">{`Couldn’t load this post. ${error}`}</p>
          <button type="button" className="cal-text-button" onClick={() => setTries(tries + 1)}>Try again</button>
        </div>
      </article>
    );
  }
  if (!loaded) return <article className="po-page"><div className="pb-head">{back}</div><p className="cal-note" aria-busy="true">Loading…</p></article>;

  const { post, urls, banner, reactions, comments, tags, readOnly, bannerFailed } = loaded;
  const selfie = photos.find((p) => p.bucket === "selfies") ?? null;
  const pages = photos.filter((p) => p.bucket === "monitors");
  const title = post.workoutLabel ?? "Training";
  const edited = post.photoVerified && post.segments.some((s) => s.wasEdited);
  const rank = banner ? [
    ...(banner.overallRank !== null ? [`${ordinal(banner.overallRank)} overall`] : []),
    ...(banner.categoryRank !== null && banner.categoryLabel ? [`${ordinal(banner.categoryRank)} ${banner.categoryLabel}`] : []),
  ].join(", ") : "";
  const shownComments = comments ? (allComments ? comments : comments.slice(-COMMENTS_SHOWN)) : [];

  return (
    <article className="po-page" aria-label={`${title}, ${post.author.displayName}`}>
      <div className="pb-head">
        {back}
        <h2 className="pb-title">{title}</h2>
      </div>
      <p className="rc-meta num pp-date">{fullDay(post.postedAt)}</p>
      <div className="pp-author">
        <RowerAvatar name={post.author.displayName} />
        <span className="pp-author-name">{post.author.displayName}</span>
      </div>
      <PostPhotoPager pages={pages} selfie={selfie} urls={urls} onOpen={(photo) => setOpen(photos.findIndex((p) => p.bucket === photo.bucket && p.path === photo.path))} />
      {open !== null && open >= 0 && <PhotoViewer photos={photos} start={open} urls={urls} onClose={() => setOpen(null)} />}

      {bannerFailed && <p className="cal-note">Couldn’t load the test result.</p>}
      {banner && (
        <div className="rp-card pp-banner">
          <div className="pp-overline num">{`${banner.label} test`}</div>
          <div className="pp-banner-line">
            <span className="pp-banner-value num">{banner.value.duration ? metresText(banner.value.distanceM) : durationMsText(banner.value.timeMs)}</span>
            {banner.isPersonalBest && <span className="rc-meta">Personal best</span>}
          </div>
          {rank && <p className="pp-rank num">{rank}</p>}
        </div>
      )}

      <div className="rp-card pp-total">
        <div className="pp-total-head">
          <span className="rc-label">SESSION TOTAL</span>
          {edited && <span className="pp-tag">EDITED</span>}
          {!post.photoVerified && post.loggedLate && <span className="rc-meta">Logged later</span>}
        </div>
        <div className="pp-total-line">
          <span className="pp-total-value num">{metresText(post.totalDistanceM)}</span>
          <span className="rc-meta num">{`${durationMsText(post.totalTimeMs)} · ${post.avgSplitMs !== null ? durationMsText(post.avgSplitMs) : "—"} /500m`}</span>
        </div>
        <p className="rc-meta num">{postedLabel(post.postedAt)}</p>
      </div>

      <div className="rp-card pp-breakdown">
        <button type="button" className="pp-breakdown-head" aria-expanded={breakdown} onClick={() => setBreakdown(!breakdown)}>
          <span className="rc-label">SPLIT BREAKDOWN</span>
          <span className="rc-label pp-count num">{post.segments.length}</span>
          <span className="pp-chevron" aria-hidden="true">{breakdown ? "⌃" : "⌄"}</span>
        </button>
        {breakdown && (
          <div>
            {post.segments.map((segment) => (
              <div key={segment.id}>
                <SegmentRow segment={segment} workoutLabel={post.workoutLabel} url={segment.monitorPhotoPath ? urls.get(`monitors/${segment.monitorPhotoPath}`) : undefined}
                  onOpen={() => setOpen(Math.max(0, photos.findIndex((p) => p.bucket === "monitors" && p.path === segment.monitorPhotoPath)))} />
                {segment.reps.length > 0 && <RepTable reps={segment.reps} />}
              </div>
            ))}
          </div>
        )}
      </div>

      {reactions.length > 0 && (
        <ul className="pp-reactions" aria-label="Reactions">
          {reactions.map((r) => (
            <li key={r.kind.key} className="pp-reaction" aria-label={`${r.kind.name}, ${r.count}`}>
              <span aria-hidden="true">{r.kind.emoji}</span> <span className="num">{r.count}</span>
            </li>
          ))}
        </ul>
      )}
      {post.caption && <p className="pp-caption">{post.caption}</p>}
      {tags.length > 0 && <TrainedWithLine tags={tags} />}

      <h3 className="rc-label pp-comments-title">COMMENTS</h3>
      {comments === null && <p className="cal-note">Couldn’t load the comments.</p>}
      {comments !== null && comments.length === 0 && <p className="cal-note">No comments yet.</p>}
      {shownComments.length > 0 && (
        <ul className="pp-comments">
          {shownComments.map((c) => (
            <li key={c.id} className="pp-comment">
              <RowerAvatar name={c.authorName} />
              <div>
                <div><span className="pp-comment-author">{c.authorName}</span> <span className="rc-meta num">{postedAgoLabel(c.createdAt, now)}</span></div>
                <p>{c.body}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
      {comments !== null && comments.length > COMMENTS_SHOWN && (
        <button type="button" className="cal-text-button" onClick={() => setAllComments(!allComments)}>
          {allComments ? "Show fewer" : `View all ${comments.length}`}
        </button>
      )}
      {readOnly && <p className="rc-meta pp-note">You can see this as their coach. Only people they share it with can comment or react.</p>}
    </article>
  );
}

function SegmentRow({ segment, workoutLabel, url, onOpen }: { segment: PostSegment; workoutLabel: string | null; url?: string; onOpen: () => void }) {
  return (
    <div className="pp-segment">
      <button type="button" className="pp-thumb" aria-label="Open photo" onClick={onOpen} disabled={!segment.monitorPhotoPath}>
        {url ? <img src={url} alt="Monitor photo for this piece" /> : null}
      </button>
      <span className="rc-label pp-badge">{badgeText(segment, workoutLabel)}</span>
      <span className="pp-metres num">{metresText(segment.distanceM)}</span>
      <span className="rc-meta pp-time num">{durationMsText(segment.timeMs)}</span>
      <span className="rc-meta num">{segment.splitMs !== null ? durationMsText(segment.splitMs) : "—"}</span>
      <span className="rc-meta pp-rate num">{segment.rate !== null ? `r${Math.round(segment.rate)}` : "—"}</span>
    </div>
  );
}

/** An interval piece's reps: number, time, metres, split and rate, the fastest split marked. */
function RepTable({ reps }: { reps: readonly FeedRep[] }) {
  const best = fastest(reps)?.number;
  return (
    <table className="pp-reps">
      <thead>
        <tr><th scope="col" className="pp-rep-number">#</th><th scope="col">Time</th><th scope="col">Metres</th><th scope="col">/500m</th><th scope="col">Rate</th></tr>
      </thead>
      <tbody>
        {reps.map((rep) => (
          <tr key={rep.number} aria-label={`Rep ${rep.number}${rep.number === best ? ", fastest" : ""}`}>
            <td className="pp-rep-number num">{rep.number}</td>
            <td className="num">{durationMsText(rep.timeMs)}</td>
            <td className="num">{metresText(rep.distanceM)}</td>
            <td className={rep.number === best ? "pp-rep-fastest num" : "num"}>{splitTenthsText(rep.splitMs)}</td>
            <td className="num">{rep.rate ?? "–"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const firstName = (name: string) => name.split(" ")[0] ?? name;

/** "with Ann, Ben and 2 others" (TrainedWithLine): up to four names, else three and a count. */
function TrainedWithLine({ tags }: { tags: readonly TrainedWith[] }) {
  const shown = tags.length <= 4 ? tags : tags.slice(0, 3);
  const hidden = tags.length - shown.length;
  const names = shown.map((t) => firstName(t.displayName));
  if (hidden > 0) names.push(`${hidden} others`);
  const text = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  return <p className="rc-meta num pp-with">{`with ${text}`}</p>;
}
