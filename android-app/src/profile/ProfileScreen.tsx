import { router } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { GlassButton, IconButton, PrimaryButton, TextButton } from "@/design/Buttons";
import { Icon } from "@/design/Icon";
import { MessageCard } from "@/design/MessageCard";
import { Page } from "@/design/Page";
import { Press } from "@/design/Press";
import { Segmented } from "@/design/Segmented";
import { useColours } from "@/design/theme";
import { icon, radius, size, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { duration, metres } from "@/lib/format";
import { usePostEvents } from "@/lib/postEvents";
import { useLoad } from "@/lib/useLoad";
import { forgetViewer } from "@/lib/viewer";
import { TabScroll } from "@/shell/TabScroll";
import { PostedDays, VolumeChart } from "./Charts";
import { PostGrid } from "./PostGrid";
import { PredictionCard, TARGETS, usePredictions } from "./Predictions";
import { BestTiles, Chip, Panel, SectionTitle, StatRow } from "./ProfileBits";
import { ProfileHead } from "./ProfileHead";
import { compact, countPosted } from "./profileRules";
import { loadProfile, type Profile, type Stats } from "./profileService";

const TABS = ["Overview", "PBs", "Posts"];
const MY_TOP_TESTS = ["2k", "5k"];
const THEIR_TOP_TESTS = ["2k", "30min"];

function useProfile(id: string | null) {
  const loaded = useLoad(useCallback(() => loadProfile(id), [id]));
  const { reload } = loaded;
  usePostEvents((event) => {
    if (event.kind !== "comments") void reload();
  });
  return loaded;
}

/** The Profile tab. */
export function MyProfile() {
  const { data, error, reload } = useProfile(null);
  return (
    <TabScroll tab="profile" title="Profile" onRefresh={reload} actions={<IconButton name="settings" label="Settings" onPress={() => router.push("/settings")} />}>
      <Body profile={data} error={error} reload={reload} />
    </TabScroll>
  );
}

/** Another rower, or yourself from a post or a list. */
export function RowerProfile({ id }: { id: string }) {
  const { data, busy, error, reload } = useProfile(id);
  const refresh = async () => {
    forgetViewer();
    await reload();
  };
  return (
    <Page title="Rower profile" onRefresh={refresh}>
      {!data && !busy && !error ? <MessageCard title="This profile isn’t here" body="The account was deleted, or it isn’t shared with you." /> : <Body profile={data} error={error} reload={reload} />}
    </Page>
  );
}

function Body({ profile, error, reload }: { profile: Profile | null; error: string | null; reload: () => Promise<void> }) {
  if (!profile) {
    return error
      ? <MessageCard title="Couldn’t load the profile" body={error}><PrimaryButton title="Try again" onPress={() => void reload()} /></MessageCard>
      : <ActivityIndicator accessibilityLabel="Loading" style={{ paddingVertical: space.group }} />;
  }
  return (
    <View style={{ gap: space.loose }}>
      {error ? <Txt kind="meta" colour="error">{error}</Txt> : null}
      <ProfileHead profile={profile} asMine={profile.isMe} onChanged={reload} />
      {!profile.stats ? <Locked /> : profile.isMe ? <Mine profile={profile} stats={profile.stats} /> : <Theirs profile={profile} stats={profile.stats} />}
    </View>
  );
}

function Locked() {
  return (
    <Panel style={{ alignItems: "center", gap: space.gap, paddingVertical: space.group, paddingHorizontal: space.section }}>
      <Icon name="lock" size={icon.feature} colour="inkSecondary" />
      <Txt kind="heading">This profile is private</Txt>
      <Txt kind="meta" colour="inkSecondary" style={{ textAlign: "center" }}>Send a follow request to see their stats, personal bests, followers and following.</Txt>
    </Panel>
  );
}

const thisWeek = (stats: Stats) => compact(stats.weeks[stats.weeks.length - 1].metres);

function Mine({ profile, stats }: { profile: Profile; stats: Stats }) {
  const [tab, setTab] = useState(0);
  const openTest = (key: string) => router.push({ pathname: "/pbs/[key]", params: { key } });
  return (
    <>
      <StatRow stats={[
        { value: thisWeek(stats), label: "weekly volume" }, { value: String(stats.sessions), label: stats.sessions === 1 ? "session" : "sessions" },
        { value: String(stats.tests.filter((tile) => tile.value).length), label: "PBs" }, { value: String(stats.streak), label: "streak days" },
      ]} />
      <Segmented label="Your profile" options={TABS} selected={tab} onSelect={setTab} />
      {tab === 0 ? <Overview profile={profile} stats={stats} onOpenTest={openTest} /> : tab === 1 ? <BestTiles tiles={stats.tests} onOpen={openTest} /> : <PostGrid posts={stats.posts} owner={profile.id} />}
    </>
  );
}

function Overview({ profile, stats, onOpenTest }: { profile: Profile; stats: Stats; onOpenTest: (key: string) => void }) {
  const predictions = usePredictions(stats);
  const latest = stats.posts[0];
  return (
    <View style={{ gap: space.tight }}>
      <SectionTitle title="Top personal bests"><TextButton title="View all" onPress={() => router.push("/pbs")} /></SectionTitle>
      <BestTiles tiles={stats.tests.filter((tile) => MY_TOP_TESTS.includes(tile.test.key))} onOpen={onOpenTest} />
      {TARGETS.map((target) => <PredictionCard key={target.title} target={target} predictions={predictions} />)}
      <SectionTitle title="Weekly volume"><Chip text="12 weeks" /></SectionTitle>
      <VolumeChart weeks={stats.weeks} />
      <SectionTitle title="Consistency"><Chip text={`${countPosted(stats.days)} active days`} /></SectionTitle>
      <PostedDays days={stats.days} streak={stats.streak} restsLeft={stats.restsLeft} />
      {latest ? <><SectionTitle title="Recent activity" /><Latest post={latest} /></> : null}
      <View style={{ marginTop: space.loose }}><GlassButton title="Season Wrapped" leading={<Icon name="star" size={icon.small} />} onPress={() => router.push("/wrapped")} /></View>
      <SectionTitle title="Club" />
      <GlassButton title={!profile.clubRole ? "Join or create a club" : profile.clubRole === "member" ? "Your club" : "Manage your club"} onPress={() => router.push("/club")} />
      {profile.waitingFor ? <Txt kind="meta" colour="inkSecondary">{`Join request pending · ${profile.waitingFor}`}</Txt> : null}
      {profile.invitedBy.map((club) => <TextButton key={club} align="flex-start" title={`${club} invited you to join · View`} onPress={() => router.push("/club")} />)}
    </View>
  );
}

function Latest({ post }: { post: Stats["posts"][number] }) {
  const colours = useColours();
  return (
    <Press onPress={() => router.push({ pathname: "/post/[id]", params: { id: post.id } })} style={{ flexDirection: "row", alignItems: "center", gap: space.loose, padding: space.card, borderRadius: radius.card, borderWidth: size.hairline, borderColor: colours.cardEdge, backgroundColor: colours.card }}>
      <View style={{ flex: 1, gap: space.caption }}>
        <Txt kind="row">{`${post.label ?? "Training"} · ${metres(post.metres)}`}</Txt>
        <Txt kind="label" colour="inkSecondary">{`${duration(post.timeMs)} · View workout`}</Txt>
      </View>
      <Icon name="chevronRight" size={icon.small} />
    </Press>
  );
}

const place = (rank: number | null | undefined) => (rank ? `#${rank}` : "—");
function Theirs({ profile, stats }: { profile: Profile; stats: Stats }) {
  return (
    <View style={{ gap: space.tight }}>
      <SectionTitle title="Volume · This week" />
      <StatRow stats={[
        { value: thisWeek(stats), label: "metres" }, { value: place(stats.ranks?.volume), label: "volume ranking" },
        { value: String(stats.weekSessions), label: stats.weekSessions === 1 ? "session" : "sessions" }, { value: String(stats.streak), label: "streak days" },
      ]} />
      <SectionTitle title="Personal bests" />
      <BestTiles long tiles={stats.tests.filter((tile) => THEIR_TOP_TESTS.includes(tile.test.key))} onOpen={(key) => router.push({ pathname: "/pbs/[key]", params: { key, rower: profile.id } })} />
      {profile.club ? (
        <>
          <SectionTitle title="Club rankings" />
          <StatRow stats={[{ value: place(stats.ranks?.volume), label: "weekly volume" }, { value: place(stats.ranks?.twoK), label: "2k test" }, { value: place(stats.ranks?.fiveK), label: "5k test" }]} />
        </>
      ) : null}
    </View>
  );
}
