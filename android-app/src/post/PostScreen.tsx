import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useAction } from "@/auth/useAction";
import { DestructiveButton, PrimaryButton, TextButton } from "@/design/Buttons";
import { Group, GroupButton } from "@/design/Grouped";
import { MessageCard } from "@/design/MessageCard";
import { goBack, Page } from "@/design/Page";
import { PhotoViewer } from "@/design/PhotoViewer";
import { Sheet } from "@/design/Sheet";
import { useColours } from "@/design/theme";
import { radius, size, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { photosOf } from "@/feed/post";
import { ReactionRow } from "@/feed/ReactionRow";
import { countReactions } from "@/feed/reactions";
import { TrainedWith } from "@/feed/TrainedWith";
import { tellPosts } from "@/lib/postEvents";
import { getSupabase } from "@/lib/supabase";
import { forgetViewer } from "@/lib/viewer";
import { CommentRow } from "./CommentRow";
import { Composer } from "./Composer";
import { PostHero } from "./PostHero";
import { PiecesCard, TestCard, TotalsCard } from "./PostNumbers";
import { blockPerson, DELETE_WARNING, deletePost, removeMyTag, setPostPrivate, setTags } from "./postService";
import { ReportSheet, type Reported } from "./ReportSheet";
import { TagPicker } from "./TagPicker";
import { useComments } from "./useComments";
import { usePost, type LoadedPost } from "./usePost";

const COMMENTS_SHOWN = 3;
type Open = "menu" | "delete" | "block" | "tags" | null;

export function PostScreen({ id }: { id: string }) {
  const colours = useColours();
  const { loaded, gone, error, load, react, toggleFollow, reloadTags, markPrivate } = usePost(id);
  const thread = useComments(id);
  const [open, setOpen] = useState<Open>(null);
  const [reported, setReported] = useState<Reported | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const tagging = useAction();

  if (!loaded) {
    return (
      <Page title="Workout">
        {gone ? <MessageCard title="This post isn’t here any more" body="It was deleted, or it isn’t shared with you." />
          : error ? <MessageCard title="Couldn’t load the post" body={error}><PrimaryButton title="Try again" onPress={() => void load()} /></MessageCard>
          : <ActivityIndicator accessibilityLabel="Loading" color={colours.ink} />}
      </Page>
    );
  }
  const { post, me, isMine, tags } = loaded;
  const comments = thread.comments ?? [];
  const urls = [...photosOf(post).flatMap((path) => loaded.photos.get(path) ?? []), ...(loaded.selfie ? [loaded.selfie] : [])];
  return (
    <KeyboardAvoidingView behavior={Platform.OS === "android" ? "height" : undefined} style={{ flex: 1, backgroundColor: colours.ground }}>
      <ScrollView keyboardShouldPersistTaps="handled" style={{ flex: 1 }}>
        <PostHero loaded={loaded} onMenu={() => setOpen("menu")} onFollow={toggleFollow} onOpenPhoto={setViewing} />
        <View style={{ marginTop: -radius.feedCard, borderTopLeftRadius: radius.feedCard, borderTopRightRadius: radius.feedCard, backgroundColor: colours.ground }}>
          <View style={{ width: "100%", maxWidth: size.formMax, alignSelf: "center", gap: space.card, padding: space.card, paddingTop: space.section }}>
            {error ? <Txt colour="error">{error}</Txt> : null}
            {loaded.postedBy ? <Txt colour="inkSecondary">{`${loaded.postedBy} posted this for you, because you rowed in turns.`}</Txt> : null}
            {post.is_private ? <Txt kind="meta" colour="inkSecondary">Private: only you can see this post.</Txt> : null}
            {loaded.banner ? <TestCard banner={loaded.banner} /> : null}
            <TotalsCard post={post} />
            <PiecesCard post={post} photos={loaded.photos} onOpenPhoto={setViewing} />
            <ReactionRow counts={countReactions(loaded.reactions, me)} canReact={loaded.canInteract} onToggle={(kind) => void react(kind)} />
            {post.caption ? <Txt kind="body">{post.caption}</Txt> : null}
            <TrainedWith tags={tags} everyone />
            {isMine ? <TextButton align="flex-start" title={tags.length === 0 ? "Tag who you trained with" : "Change who you trained with"} onPress={() => setOpen("tags")} /> : null}
            {!isMine && tags.some((tag) => tag.user_id === me) ? (
              <TextButton align="flex-start" title="Remove me from this post" busy={tagging.busy} onPress={() => void tagging.run(async () => {
                await removeMyTag(getSupabase(), id);
                await reloadTags();
              })} />
            ) : null}
            {tagging.error && open !== "tags" ? <Txt colour="error">{tagging.error}</Txt> : null}
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: size.tap }}>
              <Txt kind="section" colour="inkSecondary" accessibilityRole="header">Comments</Txt>
              {comments.length > COMMENTS_SHOWN ? <TextButton title={`View all ${comments.length}`} onPress={() => router.push(`/post/${id}/comments`)} /> : null}
            </View>
            {thread.comments && comments.length === 0 ? <Txt colour="inkSecondary">No comments yet.</Txt> : null}
            {comments.slice(-COMMENTS_SHOWN).map((comment) => <CommentRow key={comment.id} comment={comment} onReport={comment.user_id === me ? null : () => setReported({ comment_id: comment.id })} />)}
          </View>
        </View>
      </ScrollView>
      <Composer canComment={loaded.canInteract} error={thread.error} onSend={thread.send} />

      {open === "menu" ? <PostMenu loaded={loaded} onClose={() => setOpen(null)} onDelete={() => setOpen("delete")} onBlock={() => setOpen("block")} onPrivate={markPrivate} onReport={() => {
        setOpen(null);
        setReported({ session_id: id });
      }} /> : null}
      {open === "delete" ? <Confirm title="Delete this post?" body={DELETE_WARNING} action="Delete" onClose={() => setOpen(null)} onConfirm={async () => {
        await deletePost(getSupabase(), post);
        tellPosts({ kind: "deleted", id });
        goBack();
      }} /> : null}
      {open === "block" ? <Confirm title={`Block ${post.profiles.display_name}?`} body="You won’t see their posts, and they won’t see yours." action="Block" onClose={() => setOpen(null)} onConfirm={async () => {
        await blockPerson(getSupabase(), me, post.user_id);
        forgetViewer();
        tellPosts({ kind: "clubChanged" });
        goBack();
      }} /> : null}
      {open === "tags" ? <TagPicker selected={tags.map((tag) => tag.user_id)} busy={tagging.busy} error={tagging.error} onClose={() => setOpen(null)} onSave={(ids) => void tagging.run(async () => {
        await setTags(getSupabase(), id, ids);
        await reloadTags();
        setOpen(null);
      })} /> : null}
      {reported ? <ReportSheet what={reported} onClose={() => setReported(null)} /> : null}
      {viewing ? <PhotoViewer urls={urls} start={Math.max(0, urls.indexOf(viewing))} onClose={() => setViewing(null)} /> : null}
    </KeyboardAvoidingView>
  );
}

type MenuProps = { loaded: LoadedPost; onClose: () => void; onDelete: () => void; onBlock: () => void; onReport: () => void; onPrivate: (on: boolean) => void };
function PostMenu({ loaded, onClose, onDelete, onBlock, onReport, onPrivate }: MenuProps) {
  const { busy, error, run } = useAction();
  const { post, isMine } = loaded;
  const privacy = () => run(async () => {
    await setPostPrivate(getSupabase(), post.id, !post.is_private);
    onPrivate(!post.is_private);
    tellPosts({ kind: "corrected", id: post.id });
    onClose();
  });
  return (
    <Sheet title="This post" onClose={onClose}>
      {isMine ? (
        <Group footer={post.is_private ? null : "A private post is seen only by you, and its metres don’t count on the leaderboards."}>
          <GroupButton title={post.is_private ? "Make visible" : "Make private"} disabled={busy} onPress={() => void privacy()} />
          <GroupButton title="Delete post" destructive disabled={busy} onPress={onDelete} />
        </Group>
      ) : (
        <Group>
          <GroupButton title="Report post" onPress={onReport} />
          <GroupButton title={`Block ${post.profiles.display_name}`} destructive onPress={onBlock} />
        </Group>
      )}
      {error ? <Txt colour="error">{error}</Txt> : null}
    </Sheet>
  );
}

function Confirm({ title, body, action, onConfirm, onClose }: { title: string; body: string; action: string; onConfirm: () => Promise<void>; onClose: () => void }) {
  const { busy, error, run } = useAction();
  return (
    <Sheet title={title} onClose={onClose}>
      <Txt colour="inkSecondary">{body}</Txt>
      {error ? <Txt colour="error">{error}</Txt> : null}
      <DestructiveButton title={action} busy={busy} onPress={() => void run(onConfirm)} />
      <TextButton title="Cancel" disabled={busy} onPress={onClose} />
    </Sheet>
  );
}
