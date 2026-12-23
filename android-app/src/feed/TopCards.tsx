import { router } from "expo-router";
import { View } from "react-native";
import { boatSetup, label as boatLabel } from "@web/coach/rules/boatType";
import { firstName, riggingLine, seatPhrase } from "@web/coach/rules/boatRules";
import { isOpenForPosting, pieceLabel } from "@web/coach/rules/challengeRules";
import { splitTenthsText, splitText } from "@web/coach/rules/workoutRules";
import { BoatStrip } from "@/boats/BoatStrip";
import { ChallengeCard } from "@/challenges/ChallengeCard";
import { Pill } from "@/design/Buttons";
import { Icon } from "@/design/Icon";
import { PanelLink } from "@/design/PanelLink";
import { Press } from "@/design/Press";
import { useColours } from "@/design/theme";
import { icon, radius, size, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { clock, dayDate, dayLabel } from "@/lib/dates";
import type { TodaysWorkout } from "@/log/todaysWorkouts";
import type { Period } from "@/wrapped/wrappedRules";
import { FeedPanel, PanelTop } from "./FeedPanel";
import type { CoachScores, FeedBoat, TopCards as Cards } from "./loadTopCards";

const logFor = (id: string) => router.push({ pathname: "/log", params: { workout: id } });

/** Everything above the posts: what to do today, then what the club has on. */
export function TopCards({ cards }: { cards: Cards }) {
  const now = new Date();
  return (
    <>
      {cards.workouts.map((workout) => <WorkoutCard key={workout.id} workout={workout} />)}
      {cards.scores.map((scores) => <ScoresCard key={scores.workoutId} card={scores} />)}
      {cards.boats.map((boat) => <BoatCard key={boat.boat.id} item={boat} />)}
      {cards.wrapped ? <WrappedCard period={cards.wrapped} /> : null}
      {cards.challenges?.items.map((item) => {
        const id = item.type === "event" ? item.event.id : item.challenge.id;
        const { list } = cards.challenges!;
        return (
          <ChallengeCard key={id} item={item} standings={list.standings.get(id)} squads={list.squads} me={list.viewer.userId}
            action={item.type === "event" && isOpenForPosting(item.event, now) ? { title: `Log your ${pieceLabel(item.event)}`, onPress: () => router.push("/log") } : undefined} />
        );
      })}
    </>
  );
}

function WorkoutCard({ workout }: { workout: TodaysWorkout }) {
  const figures = [["Rate", workout.rate], ["Split", workout.targetSplitMs === null ? null : splitText(workout.targetSplitMs)], ["Pieces", workout.pieces]].filter(([, value]) => value);
  return (
    <FeedPanel tinted>
      <PanelTop title="Today’s workout" chip={workout.badge} />
      <Txt kind="name">{workout.title}</Txt>
      <Txt kind="meta" colour="inkSecondary">{workout.from}</Txt>
      {workout.description ? <Txt kind="meta">{workout.description}</Txt> : null}
      {figures.length > 0 ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: space.screen, rowGap: space.caption }}>
          {figures.map(([label, value]) => <Txt key={label} kind="meta" colour="inkSecondary">{`${label} `}<Txt kind="metaStrong">{value}</Txt></Txt>)}
        </View>
      ) : null}
      <View style={{ alignSelf: "flex-start", marginTop: space.caption }}><Pill title="Log it" on label={`Log ${workout.title}`} onPress={() => logFor(workout.id)} /></View>
    </FeedPanel>
  );
}

const TILES_ACROSS = 3;
function ScoresCard({ card }: { card: CoachScores }) {
  const colours = useColours();
  const across = Math.min(card.tiles.length, TILES_ACROSS);
  const rows = Array.from({ length: Math.ceil(card.tiles.length / across) }, (_, row) => card.tiles.slice(row * across, (row + 1) * across));
  return (
    <FeedPanel style={{ gap: space.loose }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.loose }}>
        <View style={{ width: size.rowIcon, height: size.rowIcon, borderRadius: radius.full, alignItems: "center", justifyContent: "center", backgroundColor: colours.brandSoft }}><Icon name="pencil" size={icon.small} colour="brand" /></View>
        <View style={{ flex: 1 }}>
          <Txt kind="row">Your coach noted your scores</Txt>
          <Txt kind="meta" colour="inkSecondary">{[dayLabel(dayDate(card.day)), card.title, ...(card.erg === null ? [] : [`erg ${card.erg}`])].join(" · ")}</Txt>
        </View>
      </View>
      <View style={{ gap: space.tight }}>
        {rows.map((row, index) => (
          <View key={index} style={{ flexDirection: "row", gap: space.tight }}>
            {Array.from({ length: across }, (_, place) => {
              const tile = row[place];
              return tile ? (
                <View key={place} accessible style={{ flex: 1, alignItems: "center", gap: space.hair, padding: space.gap, borderRadius: radius.feedInner, backgroundColor: colours.raised }}>
                  <Txt kind="label" colour="inkSecondary">{tile.label}</Txt>
                  <Txt kind="heading" colour={tile.splitMs === null ? "inkFaint" : "ink"} numberOfLines={1} adjustsFontSizeToFit>{tile.satOut ? "out" : tile.splitMs === null ? "–" : splitTenthsText(tile.splitMs)}</Txt>
                </View>
              ) : <View key={place} style={{ flex: 1 }} />;
            })}
          </View>
        ))}
      </View>
      {card.postedSplitMs !== null ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.tight }}>
          <Icon name="check" size={icon.small} colour="inkSecondary" />
          <Txt kind="meta" colour="inkSecondary" style={{ flex: 1 }}>{`You posted this session · your average ${splitTenthsText(card.postedSplitMs)}`}</Txt>
        </View>
      ) : (
        <>
          <Txt kind="meta" colour="inkSecondary">Your coach’s numbers don’t count towards your volume, pieces or PBs. Log the session yourself to count it.</Txt>
          <PanelLink title="Log your session" icon="plus" onPress={() => logFor(card.workoutId)} />
        </>
      )}
    </FeedPanel>
  );
}

function BoatCard({ item: { boat, session, names, mySeat, from } }: { item: FeedBoat }) {
  const setup = boatSetup(boat.boatType, boat.rigging, boat.sides);
  const weekday = session.startsAt.toLocaleDateString("en-GB", { weekday: "short" });
  const about = [from ? `From ${from}` : null, riggingLine(setup).toLowerCase(), session.meetAt ? `meet at ${session.meetAt}` : null].filter(Boolean).join(" · ");
  return (
    <FeedPanel tinted>
      <PanelTop title={`Your boat · ${weekday} ${clock(session.startsAt)}`} chip={boatLabel(boat.boatType)} />
      <Txt kind="name">{mySeat === null ? boat.name : `${seatPhrase(mySeat, boat.boatType)} ${boat.name}`}</Txt>
      <Txt kind="meta" colour="inkSecondary">{about}</Txt>
      <BoatStrip setup={setup} names={new Map([...names].map(([seat, name]) => [seat, firstName(name)]))} colour={boat.colour} mySeat={mySeat} />
      {session.plan ? <Txt kind="meta">{session.plan}</Txt> : null}
    </FeedPanel>
  );
}

function WrappedCard({ period }: { period: Period }) {
  const colours = useColours();
  return (
    <Press onPress={() => router.push({ pathname: "/wrapped", params: { term: period.id } })} accessibilityLabel={`Your ${period.title} Wrapped is ready`}>
      <FeedPanel style={{ flexDirection: "row", alignItems: "center", gap: space.loose }}>
        <View style={{ width: size.tap, height: size.tap, borderRadius: radius.feedInner, alignItems: "center", justifyContent: "center", backgroundColor: colours.brandSoft }}><Icon name="star" colour="brand" /></View>
        <View style={{ flex: 1, gap: space.hair }}>
          <Txt kind="metaStrong" colour="brand">Season Wrapped</Txt>
          <Txt kind="row">{`Your ${period.title} Wrapped is ready`}</Txt>
          <Txt kind="meta" colour="inkSecondary">Your metres, streaks, PBs and crew from the term. Share any page.</Txt>
        </View>
        <Icon name="chevronRight" size={icon.small} colour="inkSecondary" />
      </FeedPanel>
    </Press>
  );
}
