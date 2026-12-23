import { router } from "expo-router";
import { useCallback } from "react";
import { ActivityIndicator, View } from "react-native";
import { eventStatus, isOpenForPosting, isRacedOnTime, pieceLabel, splitMs } from "@web/coach/rules/challengeRules";
import { eventWhen, eventWindow, groupText, ordinal, resultText } from "@web/coach/rules/challengeText";
import { PrimaryButton } from "@/design/Buttons";
import { Group } from "@/design/Grouped";
import { Hint } from "@/design/Hint";
import { MessageCard } from "@/design/MessageCard";
import { Page } from "@/design/Page";
import { Press } from "@/design/Press";
import { useColours } from "@/design/theme";
import { size, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { pace, plural } from "@/lib/format";
import { usePaceDisplay } from "@/lib/paceDisplay";
import { usePostEvents } from "@/lib/postEvents";
import { useLoad } from "@/lib/useLoad";
import { Card, Heading, Kind } from "./ChallengeBits";
import { loadErgEvent } from "./challengeService";

type Loaded = NonNullable<Awaited<ReturnType<typeof loadErgEvent>>>;

export function ErgEventScreen({ id }: { id: string }) {
  const { data, error, busy, reload } = useLoad(useCallback(() => loadErgEvent(id), [id]));
  usePostEvents((event) => {
    if (event.kind === "posted") void reload();
  });
  return (
    <Page title="Erg event" onRefresh={reload}>
      {error ? <MessageCard title="Couldn’t load the event" body={error}><PrimaryButton title="Try again" onPress={() => void reload()} /></MessageCard>
        : data ? <Body loaded={data} /> : busy ? <ActivityIndicator accessibilityLabel="Loading" /> : <MessageCard title="It’s gone" body="This event is no longer there." />}
    </Page>
  );
}

function Body({ loaded: { event, board, viewer } }: { loaded: Loaded }) {
  const colours = useColours();
  const { display } = usePaceDisplay();
  const now = new Date();
  const piece = pieceLabel(event);
  const place = board.findIndex((row) => row.userId === viewer.userId) + 1;
  const caption = board.length === 0 ? (isRacedOnTime(event) ? "Fastest first" : "Furthest first") : `${plural(board.length, "result")}${place ? ` · you’re ${ordinal(place)}` : ""}`;
  return (
    <>
      <View style={{ gap: space.chip }}>
        <Kind text={`Erg event · ${piece}`} />
        <Txt kind="name" accessibilityRole="header">{event.title}</Txt>
        <Txt kind="meta" colour="inkSecondary">{eventWindow(event)}</Txt>
        <Txt kind="metaStrong" colour="brand">{eventWhen(event, now)}</Txt>
      </View>
      {viewer.isRower && isOpenForPosting(event, now) ? (
        <Card>
          <Txt kind="row">{`Row your ${piece} and post it`}</Txt>
          <Hint kind="meta">{`With a ${piece} as the main piece, the post screen offers “Count for ${event.title}”, on already.`}</Hint>
          <PrimaryButton title="Log it" onPress={() => router.push("/log")} />
        </Card>
      ) : null}
      <View style={{ gap: space.tight }}>
        <Heading title="Board" side={caption} />
        {board.length === 0 ? <Txt kind="meta" colour="inkSecondary">{eventStatus(event, now) === "upcoming" ? `Results show here once rowers post their ${piece}.` : "No results yet."}</Txt> : (
          <Group>
            {board.map((row, index) => (
              <Press key={row.userId} onPress={() => router.push({ pathname: "/rower/[id]", params: { id: row.userId } })} accessibilityLabel={`${index + 1}, ${row.userId === viewer.userId ? "you" : row.displayName}, ${resultText(row, event)}`}
                style={{ flexDirection: "row", alignItems: "center", gap: space.loose, minHeight: size.listRow, paddingHorizontal: space.card, backgroundColor: row.userId === viewer.userId ? colours.brandSoft : undefined }}>
                <Txt colour="inkSecondary" style={{ minWidth: size.rankColumn }}>{index + 1}</Txt>
                <View style={{ flex: 1 }}>
                  <Txt kind="row" numberOfLines={1}>{row.userId === viewer.userId ? "You" : row.displayName}</Txt>
                  <Txt kind="label" colour="inkSecondary">{groupText(row)}</Txt>
                </View>
                <View style={{ alignItems: "flex-end" }}>
                  <Txt kind="row">{resultText(row, event)}</Txt>
                  <Txt kind="label" colour="inkSecondary">{pace(splitMs(row), display)}</Txt>
                </View>
              </Press>
            ))}
          </Group>
        )}
      </View>
    </>
  );
}
