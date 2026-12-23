import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, type IconName } from "@/design/Icon";
import { goBack } from "@/design/Page";
import { Pager } from "@/design/Pager";
import { Photo } from "@/design/Photo";
import { Press } from "@/design/Press";
import { useColours } from "@/design/theme";
import { icon, radius, size, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { photosOf } from "@/feed/post";
import { Avatar } from "@/people/Avatar";
import { FollowPill } from "@/people/FollowPill";
import type { LoadedPost } from "./usePost";

type Props = { loaded: LoadedPost; onMenu: () => void; onFollow: () => Promise<void>; onOpenPhoto: (url: string) => void };

/** The photos at the top of a post, with who posted it over them. */
export function PostHero({ loaded, onMenu, onFollow, onOpenPhoto }: Props) {
  const colours = useColours();
  const insets = useSafeAreaInsets();
  const [swapped, setSwapped] = useState(false);
  const [page, setPage] = useState(0);
  const { post, photos, selfie } = loaded;
  const paths = photosOf(post);
  const first = paths.length > 0 ? photos.get(paths[0]) ?? null : null;
  const name = post.profiles.display_name;
  const low = radius.feedCard + space.loose;
  return (
    <View style={{ height: size.hero, backgroundColor: colours.raised }}>
      {paths.length === 0 ? <Photo url={null} caption="Manual entry" style={{ flex: 1, paddingBottom: size.hero / 2 }} /> : (
        <Pager items={paths} keyOf={(path) => path} onPage={setPage} dotsBottom={low + size.tap + space.gap}
          render={(path, index) => {
            const url = index === 0 && swapped ? selfie : photos.get(path) ?? null;
            return <Pressable accessibilityRole="button" accessibilityLabel={`Photo ${index + 1} of ${paths.length}. Open full screen`} onPress={() => url && onOpenPhoto(url)} style={{ flex: 1 }}><Photo url={url} style={{ flex: 1 }} /></Pressable>;
          }} />
      )}
      {selfie && page === 0 && paths.length > 0 ? (
        <Press accessibilityLabel="Swap photos" onPress={() => setSwapped(!swapped)} outer={{ position: "absolute", left: space.card, top: insets.top + space.tight + size.tap + space.tight }}>
          <Photo url={swapped ? first : selfie} style={{ width: size.heroSelfieWidth, height: size.heroSelfieHeight, borderRadius: radius.photo, borderWidth: 2, borderColor: colours.card }} />
        </Press>
      ) : null}
      <View pointerEvents="box-none" style={{ position: "absolute", top: insets.top + space.tight, left: space.card, right: space.card, flexDirection: "row", justifyContent: "space-between" }}>
        <OverPhoto name="chevronLeft" label="Back" onPress={goBack} />
        <OverPhoto name="more" label="More options" onPress={onMenu} />
      </View>
      <View pointerEvents="box-none" style={{ position: "absolute", bottom: low, left: space.card, right: space.card, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.tight }}>
        <Press accessibilityLabel={`${name}. Open profile`} onPress={() => router.push(`/rower/${post.user_id}`)} outer={{ flexShrink: 1 }}
          style={{ flexDirection: "row", alignItems: "center", gap: space.tight, minHeight: size.tap, paddingLeft: space.chip, paddingRight: space.loose, borderRadius: radius.full, backgroundColor: colours.photoGlass }}>
          <Avatar id={post.user_id} name={name} diameter={size.avatarSmall} streakDays={loaded.streak} />
          <Txt kind="row" colour="onPhoto" numberOfLines={1} style={{ flexShrink: 1 }}>{name}</Txt>
          <Icon name="chevronRight" size={icon.small} colour="onPhoto" />
        </Press>
        {loaded.isMine ? null : <FollowPill state={loaded.follow} followsYou={loaded.followsMe} onPress={onFollow} />}
      </View>
    </View>
  );
}

function OverPhoto({ name, label, onPress }: { name: IconName; label: string; onPress: () => void }) {
  const colours = useColours();
  return (
    <Press accessibilityLabel={label} onPress={onPress} style={{ width: size.tap, height: size.tap, borderRadius: radius.full, alignItems: "center", justifyContent: "center", backgroundColor: colours.photoGlass }}>
      <Icon name={name} colour="onPhoto" />
    </Press>
  );
}
