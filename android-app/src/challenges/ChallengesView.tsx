import { router } from "expo-router";
import { ActivityIndicator, View } from "react-native";
import { PrimaryButton } from "@/design/Buttons";
import { MessageCard } from "@/design/MessageCard";
import { space } from "@/design/tokens";
import { Heading } from "./ChallengeBits";
import { ChallengeCard } from "./ChallengeCard";
import type { ChallengeList, ListItem } from "./challengeService";

export function ChallengesView({ list, error, onRetry }: { list: ChallengeList | null; error: string | null; onRetry: () => void }) {
  if (error) return <MessageCard title="Couldn’t load challenges" body={error}><PrimaryButton title="Try again" onPress={onRetry} /></MessageCard>;
  if (!list) return <ActivityIndicator accessibilityLabel="Loading" style={{ paddingVertical: space.group }} />;
  if (!list.viewer.clubId) return <MessageCard title="You’re not in a club" body="Join a club to take part in its challenges and erg events."><PrimaryButton title="Find a club" onPress={() => router.push("/club/find")} /></MessageCard>;
  const { onNow, comingUp, finished } = list.groups;
  if (onNow.length + comingUp.length + finished.length === 0) return <MessageCard title="No challenges yet" body="Your coaches and club admins set them; they show here and on your Feed." />;
  const section = (title: string, items: readonly ListItem[]) =>
    items.length === 0 ? null : (
      <View key={title} style={{ gap: space.tight, marginTop: space.tight }}>
        <Heading title={title} />
        {items.map((item) => {
          const { id } = item.type === "event" ? item.event : item.challenge;
          return <ChallengeCard key={id} item={item} standings={list.standings.get(id)} squads={list.squads} me={list.viewer.userId} />;
        })}
      </View>
    );
  return <>{section("On now", onNow)}{section("Coming up", comingUp)}{section("Finished", finished)}</>;
}
