import { router } from "expo-router";
import { memo, useState } from "react";
import { Pressable, View } from "react-native";
import { IconButton, Pill } from "@/design/Buttons";
import { Icon } from "@/design/Icon";
import { Pager } from "@/design/Pager";
import { Photo } from "@/design/Photo";
import { Press } from "@/design/Press";
import { useColours } from "@/design/theme";
import { icon, radius, size, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { duration, metres, pace, plural } from "@/lib/format";
import { usePaceDisplay } from "@/lib/paceDisplay";
import { Avatar } from "@/people/Avatar";
import { ClubName } from "@/people/ClubName";
import { ShareSheet } from "./ShareSheet";
import { EditedTag } from "./EditedTag";
import { isEdited, leadNumbers, photosOf, type Post, type Tag } from "./post";
import { ReactionRow } from "./ReactionRow";
import { countReactions } from "./reactions";
import { TrainedWith } from "./TrainedWith";

type Props = { post: Post; photos: ReadonlyMap<string, string>; selfie: string | null; streak: number; tags: readonly Tag[]; canInteract: boolean; viewerId: string; onReact: (id: string, kind: string) => void };

export const PostCard = memo(function PostCard({ post, photos, selfie, streak, tags, canInteract, viewerId, onReact }: Props) {
  const colours = useColours();
  const { display } = usePaceDisplay();
  const [sharing, setSharing] = useState(false);
  const lead = leadNumbers(post);
  const { display_name: name, clubs: club } = post.profiles;
  const open = () => router.push(`/post/${post.id}`);
  const paths = photosOf(post);
  const title = `${post.workout_label ?? "Training"} · Main workout`;
  const facts = [metres(post.total_distance_m), duration(post.total_time_ms), plural(post.segments.length, "piece")].join(" · ");
  const comments = post.comments[0]?.count ?? 0;
  return (
    <View style={{ gap: space.loose, padding: space.card, borderRadius: radius.feedCard, borderWidth: post.is_new_pb ? 1.5 : size.hairline, borderColor: post.is_new_pb ? colours.records : colours.cardEdge, backgroundColor: colours.card }}>
      <Press accessibilityLabel={`${name}, ${club?.name ?? "no club"}. Open profile`} onPress={() => router.push(`/rower/${post.user_id}`)} style={{ flexDirection: "row", alignItems: "center", gap: space.loose, minHeight: size.tap }}>
        <Avatar id={post.user_id} name={name} streakDays={streak} />
        <View style={{ flex: 1 }}>
          <Txt kind="heading" numberOfLines={1}>{name}</Txt>
          {club ? <ClubName club={club} /> : null}
        </View>
      </Press>
      <View style={{ aspectRatio: 4 / 3, borderRadius: radius.feedCard, overflow: "hidden" }}>
        {paths.length === 0 ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Open workout" onPress={open} style={{ flex: 1 }}><Photo url={null} caption="Manual entry" style={{ flex: 1 }} /></Pressable>
        ) : (
          <Pager items={paths} keyOf={(path) => path} render={(path, index) => <CardPhoto url={photos.get(path) ?? null} selfie={index === 0 && post.photo_verified ? selfie : null} onOpen={open} />} />
        )}
      </View>
      <View style={{ flexDirection: "row", gap: space.tight }}>
        <Metric label="Distance" value={metres(lead.distanceM)} />
        <Metric label="Time" value={duration(lead.timeMs)} />
        <Metric label={display === "split" ? "/500m" : "Watts"} value={pace(lead.splitMs, display)} />
      </View>
      {isEdited(post) ? <EditedTag /> : null}
      {post.caption ? <Txt kind="body">{post.caption}</Txt> : null}
      <TrainedWith tags={tags} />
      <Press accessibilityLabel={`${title}. ${facts}`} onPress={open} style={{ flexDirection: "row", alignItems: "center", gap: space.loose, padding: space.card, borderRadius: radius.feedInner, backgroundColor: colours.raised }}>
        <View style={{ flex: 1, gap: space.caption }}>
          <Txt kind="row">{title}</Txt>
          <Txt kind="label" colour="inkSecondary">{facts}</Txt>
        </View>
        <Icon name="chevronRight" size={icon.small} />
      </Press>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.tight, paddingTop: space.loose, borderTopWidth: size.hairline, borderTopColor: colours.line }}>
        <Pill icon="comment" title={String(comments)} label={plural(comments, "comment")} onPress={() => router.push(`/post/${post.id}/comments`)} />
        <ReactionRow counts={countReactions(post.reactions, viewerId)} canReact={canInteract} onToggle={(kind) => onReact(post.id, kind)} />
        <IconButton name="share" label="Share workout" onPress={() => setSharing(true)} />
      </View>
      {sharing ? <ShareSheet onClose={() => setSharing(false)} photo={photos.get(paths[0]) ?? null} name={name} title={post.workout_label ?? "Training"} postedAt={post.posted_at} lead={lead} /> : null}
    </View>
  );
});

export function Metric({ label, value }: { label: string; value: string }) {
  return (
    <View accessible accessibilityLabel={`${label}, ${value}`} style={{ flex: 1, gap: space.hair }}>
      <Txt kind="label" colour="inkSecondary">{label}</Txt>
      <Txt kind="name" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{value}</Txt>
    </View>
  );
}

/** The monitor photo with the selfie in the corner; tapping the small one swaps them. */
function CardPhoto({ url, selfie, onOpen }: { url: string | null; selfie: string | null; onOpen: () => void }) {
  const colours = useColours();
  const [swapped, setSwapped] = useState(false);
  return (
    <View style={{ flex: 1 }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Open workout" onPress={onOpen} style={{ flex: 1 }}>
        <Photo url={swapped ? selfie : url} style={{ flex: 1 }} />
      </Pressable>
      {selfie ? (
        <Press accessibilityLabel="Swap photos" onPress={() => setSwapped(!swapped)} outer={{ position: "absolute", top: space.gap, right: space.gap, width: "27%", height: "37%" }} style={{ flex: 1 }}>
          <Photo url={swapped ? url : selfie} style={{ flex: 1, borderRadius: radius.feedInset, borderWidth: 2, borderColor: colours.card }} />
        </Press>
      ) : null}
    </View>
  );
}
