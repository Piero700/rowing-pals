import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useAction } from "@/auth/useAction";
import { PrimaryButton } from "@/design/Buttons";
import { Group, GroupButton } from "@/design/Grouped";
import { Icon } from "@/design/Icon";
import { MessageCard } from "@/design/MessageCard";
import { Photo } from "@/design/Photo";
import { Press } from "@/design/Press";
import { Sheet } from "@/design/Sheet";
import { useColours } from "@/design/theme";
import { icon, profile, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { metres } from "@/lib/format";
import { tellPosts } from "@/lib/postEvents";
import { getSupabase } from "@/lib/supabase";
import { DELETE_WARNING, deletePost, setPostPrivate } from "@/post/postService";
import { Confirm } from "@/shell/Confirm";
import type { GridPost } from "./profileService";

/** Your last posts, three across. Hold one to hide or delete it. */
export function PostGrid({ posts, owner }: { posts: readonly GridPost[]; owner: string }) {
  const colours = useColours();
  const [held, setHeld] = useState<{ post: GridPost; asks: "menu" | "delete" } | null>(null);
  const [width, setWidth] = useState(0);
  const { busy, error, run } = useAction();
  if (posts.length === 0) return <MessageCard title="No workouts yet" body="Your posts show here."><PrimaryButton title="Post a workout" onPress={() => router.push("/log")} /></MessageCard>;
  const side = (width - profile.gridGap * (profile.gridAcross - 1)) / profile.gridAcross;
  return (
    <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={{ flexDirection: "row", flexWrap: "wrap", gap: profile.gridGap }}>
      {width > 0 ? posts.map((post) => (
        <Press key={post.id} accessibilityLabel={`${post.isPrivate ? "Private workout" : "Workout"}, ${metres(post.metres)}`} accessibilityHint="Hold for more" onPress={() => router.push({ pathname: "/post/[id]", params: { id: post.id } })} onLongPress={() => setHeld({ post, asks: "menu" })}>
          <Photo url={post.photo} style={{ width: side, height: side, borderRadius: profile.photo }} />
          {post.isPrivate ? <View style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center", borderRadius: profile.photo, backgroundColor: colours.scrim }]}><Icon name="eyeOff" size={icon.large} colour="onPhoto" /></View> : null}
          <View style={{ position: "absolute", left: space.caption, bottom: space.caption, paddingHorizontal: space.chip, borderRadius: profile.photo, backgroundColor: colours.photoGlass }}><Txt kind="nav" colour="onPhoto">{metres(post.metres)}</Txt></View>
        </Press>
      )) : null}
      {held?.asks === "menu" ? (
        <Sheet title={`${held.post.label ?? "Workout"} · ${metres(held.post.metres)}`} onClose={() => setHeld(null)}>
          <Group footer={held.post.isPrivate ? null : "A private post is seen only by you, and its metres don’t count on the leaderboards."}>
            <GroupButton title={held.post.isPrivate ? "Make visible" : "Make private"} disabled={busy} onPress={() => void run(async () => {
              await setPostPrivate(getSupabase(), held.post.id, !held.post.isPrivate);
              setHeld(null);
              tellPosts({ kind: "corrected", id: held.post.id });
            })} />
            <GroupButton title="Delete post" destructive disabled={busy} onPress={() => setHeld({ post: held.post, asks: "delete" })} />
          </Group>
          {error ? <Txt colour="error">{error}</Txt> : null}
        </Sheet>
      ) : null}
      {held?.asks === "delete" ? (
        <Confirm title="Delete this post?" body={DELETE_WARNING} action="Delete" onClose={() => setHeld(null)} onConfirm={async () => {
          await deletePost(getSupabase(), { id: held.post.id, user_id: owner });
          setHeld(null);
          tellPosts({ kind: "deleted", id: held.post.id });
        }} />
      ) : null}
    </View>
  );
}
