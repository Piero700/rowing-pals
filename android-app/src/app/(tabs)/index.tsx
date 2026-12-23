import { router } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, FlatList, RefreshControl, View } from "react-native";
import { IconButton, PrimaryButton } from "@/design/Buttons";
import { MessageCard } from "@/design/MessageCard";
import { Segmented } from "@/design/Segmented";
import { useColours } from "@/design/theme";
import { radius, size, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { AnnouncementCard } from "@/feed/AnnouncementCard";
import type { Scope } from "@/feed/feedService";
import type { Post } from "@/feed/post";
import { PostCard } from "@/feed/PostCard";
import { TopCards } from "@/feed/TopCards";
import { useFeed } from "@/feed/useFeed";
import { selfiePath } from "@/lib/photos";
import { trackBar } from "@/shell/barVisibility";
import { useReselect } from "@/shell/reselect";
import { TabHeader } from "@/shell/TabHeader";

const SCOPES: readonly Scope[] = ["following", "club"];

export default function FeedScreen() {
  const colours = useColours();
  const [scope, setScope] = useState<Scope>("club");
  const [pulling, setPulling] = useState(false);
  const { viewer, posts, extras, announcements, cards, waitingFor, error, isLoadingMore, refresh, loadMore, react } = useFeed(scope);
  const list = useRef<FlatList<Post>>(null);
  useReselect("index", useCallback(() => {
    list.current?.scrollToOffset({ offset: 0 });
    void refresh();
  }, [refresh]));
  const pull = async () => {
    setPulling(true);
    await refresh();
    setPulling(false);
  };

  const caption = scope === "following" ? "You and people you follow" : viewer ? (viewer.clubName ?? "Join a club to see your crew") : " ";
  return (
    <View style={{ flex: 1, backgroundColor: colours.ground }}>
      <TabHeader title="Your crew"><IconButton name="search" label="Find rowers" onPress={() => router.push("/people")} /></TabHeader>
      <FlatList ref={list} data={posts ?? []} keyExtractor={(post) => post.id} onScroll={trackBar} scrollEventThrottle={16} onEndReached={() => void loadMore()} onEndReachedThreshold={1.5}
        contentContainerStyle={{ width: "100%", maxWidth: size.formMax, alignSelf: "center", gap: space.loose, paddingHorizontal: space.screen, paddingBottom: size.tabBar + size.tabBottom + space.section }}
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={() => void pull()} colors={[colours.onBrand]} progressBackgroundColor={colours.brand} tintColor={colours.brand} />}
        ListHeaderComponent={
          <View style={{ gap: space.loose }}>
            <Segmented label="Whose workouts" options={["Following", "Club"]} selected={SCOPES.indexOf(scope)} onSelect={(index) => setScope(SCOPES[index])} trackRadius={radius.feedInset} segmentRadius={radius.input} />
            <Txt kind="meta" colour="inkSecondary">{caption}</Txt>
            {announcements.map((announcement) => <AnnouncementCard key={announcement.id} announcement={announcement} />)}
            <TopCards cards={cards} />
            {error && posts?.length ? <Txt kind="meta" colour="error">{error}</Txt> : null}
          </View>
        }
        ListEmptyComponent={<Empty scope={scope} loading={posts === null} error={error} clubName={viewer?.clubName ?? null} waitingFor={waitingFor} isRower={viewer?.isRower ?? true} onRetry={() => void refresh()} />}
        ListFooterComponent={isLoadingMore ? <ActivityIndicator color={colours.ink} style={{ paddingVertical: space.section }} /> : undefined}
        renderItem={({ item }) => (
          <PostCard post={item} viewerId={viewer?.userId ?? ""} photos={extras.photos} selfie={extras.selfies.get(selfiePath(item.user_id, item.id)) ?? null} streak={extras.streaks.get(item.user_id) ?? 0}
            tags={extras.tags.filter((tag) => tag.session_id === item.id)} canInteract={!extras.readOnly.has(item.id)} onReact={(id, kind) => void react(id, kind)} />
        )} />
    </View>
  );
}

type EmptyProps = { scope: Scope; loading: boolean; error: string | null; clubName: string | null; waitingFor: string | null; isRower: boolean; onRetry: () => void };
function Empty({ scope, loading, error, clubName, waitingFor, isRower, onRetry }: EmptyProps) {
  const colours = useColours();
  if (loading && !error) return <ActivityIndicator accessibilityLabel="Loading" color={colours.ink} style={{ paddingVertical: space.group }} />;
  if (error) return <MessageCard title="Couldn’t load the feed" body={error}><PrimaryButton title="Try again" onPress={onRetry} /></MessageCard>;
  if (scope === "club" && !clubName) {
    return waitingFor
      ? <MessageCard title={`Request sent to ${waitingFor}`} body="Your crew’s workouts appear here as soon as an admin accepts you." />
      : <MessageCard title="You’re not in a club" body="Find your crew to see their workouts here."><PrimaryButton title="Find a club" onPress={() => router.push("/club/find")} /></MessageCard>;
  }
  return (
    <MessageCard title="Your crew starts here" body={scope === "club" ? "No workouts in this club yet." : "No workouts from you or people you follow yet."}>
      {isRower ? <PrimaryButton title="Post a workout" onPress={() => router.push("/log")} /> : null}
    </MessageCard>
  );
}
