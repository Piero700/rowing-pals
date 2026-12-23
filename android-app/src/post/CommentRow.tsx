import { router } from "expo-router";
import { View } from "react-native";
import { Icon } from "@/design/Icon";
import { Press } from "@/design/Press";
import { useColours } from "@/design/theme";
import { icon, radius, size, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { ago } from "@/lib/dates";
import { Avatar } from "@/people/Avatar";
import type { Comment } from "./useComments";

export function CommentRow({ comment, onReport }: { comment: Comment; onReport: (() => void) | null }) {
  const colours = useColours();
  const name = comment.profiles.display_name;
  return (
    <View style={{ flexDirection: "row", gap: space.gap }}>
      <Press accessibilityLabel={`${name}. Open profile`} onPress={() => router.push(`/rower/${comment.user_id}`)}><Avatar id={comment.user_id} name={name} diameter={size.avatarSmall} /></Press>
      <View style={{ flex: 1, gap: space.hair, paddingHorizontal: space.loose, paddingVertical: space.gap, borderRadius: radius.comment, backgroundColor: colours.card }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.tight }}>
          <Txt kind="metaStrong" numberOfLines={1} style={{ flexShrink: 1 }}>{name}</Txt>
          <Txt kind="label" colour="inkSecondary" style={{ flex: 1 }}>{ago(new Date(comment.created_at))}</Txt>
          {onReport ? (
            <Press accessibilityLabel={`Report ${name}’s comment`} onPress={onReport} hitSlop={space.loose}><Icon name="flag" size={icon.chip} colour="inkFaint" /></Press>
          ) : null}
        </View>
        <Txt>{comment.body}</Txt>
      </View>
    </View>
  );
}
