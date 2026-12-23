import { useCallback } from "react";
import { ActivityIndicator, View } from "react-native";
import { dayLabel } from "@web/coach/rules/calendarRules";
import { seatPhrase } from "@web/coach/rules/rowerCalendarRules";
import { BoatTile } from "@/boats/BoatTile";
import { Card, Kind } from "@/challenges/ChallengeBits";
import { PrimaryButton } from "@/design/Buttons";
import { Hint } from "@/design/Hint";
import { MessageCard } from "@/design/MessageCard";
import { Page } from "@/design/Page";
import { space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { clock } from "@/lib/dates";
import { useLoad } from "@/lib/useLoad";
import { loadWaterSession, type WaterPage } from "./calendarService";
import { DateBlock, Fact, PageSection } from "./PageBits";

/** A water session, read-only: when and where, your boat and seat, and the other boats for those who may see them. */
export function WaterSessionScreen({ id }: { id: string }) {
  const { data, error, busy, reload } = useLoad(useCallback(() => loadWaterSession(id), [id]));
  return (
    <Page title="Water session" onRefresh={reload}>
      {error ? <MessageCard title="Couldn’t load the session" body={error}><PrimaryButton title="Try again" onPress={() => void reload()} /></MessageCard> : null}
      {data ? <Body page={data} /> : busy ? <ActivityIndicator accessibilityLabel="Loading" /> : null}
    </Page>
  );
}

function Body({ page: { session, setBy, myId, mine, others, names } }: { page: WaterPage }) {
  return (
    <>
      <Card>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.loose, paddingBottom: space.caption }}>
          <DateBlock date={session.startsAt} />
          <View style={{ flex: 1 }}>
            <Txt kind="name" accessibilityRole="header">{session.title}</Txt>
            <Txt kind="meta" colour="inkSecondary">{dayLabel(session.startsAt)}</Txt>
          </View>
          <Kind text="Water" />
        </View>
        <Fact icon="clock">{`${clock(session.startsAt)}–${clock(session.endsAt)}`}</Fact>
        {session.meetAt ? <Fact icon="pin">{`Meet at ${session.meetAt}`}</Fact> : null}
        {setBy ? <Fact icon="people">{`Set by ${setBy}`}</Fact> : null}
        {session.plan ? <Fact icon="list">{session.plan}</Fact> : null}
      </Card>
      {mine.length + others.length === 0 ? (
        <View><Txt colour="inkSecondary">No boats yet.</Txt><Hint kind="meta">Your coach crews the boats and sends them; yours shows here when it’s sent.</Hint></View>
      ) : null}
      {mine.map((boat) => {
        const seat = boat.seats.find((held) => held.userId === myId)?.seat ?? 0;
        return (
          <PageSection key={boat.id} title="Your boat">
            <Txt colour="brand">{`${seatPhrase(seat, boat.boatType)} ${boat.name}`}</Txt>
            <BoatTile boat={boat} names={names} mySeat={seat} />
          </PageSection>
        );
      })}
      {others.length ? <PageSection title={mine.length ? "Other boats" : "Boats"}>{others.map((boat) => <BoatTile key={boat.id} boat={boat} names={names} />)}</PageSection> : null}
    </>
  );
}
