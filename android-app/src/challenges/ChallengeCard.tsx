import { router } from "expo-router";
import { View } from "react-native";
import { kindLabel, pieceLabel, type ChallengeStanding, type ListItem, type SquadLike } from "@web/coach/rules/challengeRules";
import { eventWhen, eventWindow, progress, subtitle, when } from "@web/coach/rules/challengeText";
import { Press } from "@/design/Press";
import { space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { PanelLink } from "@/design/PanelLink";
import { Bar, Card, Kind } from "./ChallengeBits";

type Props = { item: ListItem; standings?: readonly ChallengeStanding[]; squads: readonly SquadLike[]; me: string; action?: { title: string; onPress: () => void } };

/** A challenge or an erg event in a list, with how it's going. */
export function ChallengeCard({ item, standings, squads, me, action }: Props) {
  if (item.type === "event") {
    const { event } = item;
    return (
      <Card>
        <Press onPress={() => router.push({ pathname: "/erg-event/[id]", params: { id: event.id } })} style={{ gap: space.tight }}>
          <Top kind={`Erg event · ${pieceLabel(event)}`} when={eventWhen(event)} />
          <Txt kind="heading">{event.title}</Txt>
          <Txt kind="meta" colour="inkSecondary">{eventWindow(event)}</Txt>
        </Press>
        {action ? <PanelLink title={action.title} icon="plus" onPress={action.onPress} /> : null}
      </Card>
    );
  }
  const { challenge } = item;
  const going = standings ? progress(challenge, standings, squads, me) : null;
  return (
    <Press onPress={() => router.push({ pathname: "/challenge/[id]", params: { id: challenge.id } })}>
      <Card>
        <Top kind={kindLabel(challenge.kind)} when={when(challenge)} />
        <Txt kind="heading">{challenge.title}</Txt>
        <Txt kind="meta" colour="inkSecondary">{subtitle(challenge)}</Txt>
        {going ? <><Txt kind="metaStrong" colour={going.isDone ? "success" : "ink"}>{going.text}</Txt><Bar fraction={going.fraction} isDone={going.isDone} isMine={challenge.kind !== "club_total"} /></> : null}
      </Card>
    </Press>
  );
}

function Top({ kind, when: text }: { kind: string; when: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.tight }}>
      <Kind text={kind} />
      <Txt kind="label" colour="inkSecondary" style={{ flexShrink: 1, textAlign: "right" }}>{text}</Txt>
    </View>
  );
}
