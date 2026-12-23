import type { ComponentRef, ReactNode, Ref } from "react";
import { StyleSheet, View } from "react-native";
import { ordinal } from "@web/coach/rules/challengeText";
import { Bar } from "@/challenges/ChallengeBits";
import { Photo } from "@/design/Photo";
import { useColours } from "@/design/theme";
import { profile, radius, size, space, type Colours } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { monthName, shortDate } from "@/lib/dates";
import { duration, metres, plural } from "@/lib/format";
import { hoursOf, isEmpty, secondsOf, type WrappedPage } from "./wrappedPages";
import type { Period } from "./wrappedRules";
import type { Season } from "./wrappedService";

type Props = { page: WrappedPage; season: Season; period: Period; name: string; soFar: boolean; photo?: string; cardRef?: Ref<ComponentRef<typeof View>> };

/** One page, drawn at a fixed size so the shared picture always looks the same whatever the phone or its text size. */
export function WrappedPageCard({ page, season, period, name, soFar, photo, cardRef }: Props) {
  const colours = useColours();
  const first = page === "crew" && season.place?.place === 1;
  const tint = page === "pbs" ? "records" : first ? "rank" : null;
  return (
    <View ref={cardRef} collapsable={false} accessible style={{ width: profile.wrappedWidth, height: profile.wrappedHeight, padding: space.group, borderRadius: radius.card, borderWidth: size.hairline, borderColor: colours.cardEdge, overflow: "hidden", backgroundColor: colours.card }}>
      {photo ? (
        <>
          <Photo url={photo} style={StyleSheet.absoluteFill} />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: colours.photoScrim }]} />
        </>
      ) : null}
      <Fixed kind="section" colour={tint ?? "inkSecondary"}>Season Wrapped</Fixed>
      {period.termId ? <Fixed kind="name" style={{ paddingTop: space.caption }}>{period.title + (soFar ? " so far" : "")}</Fixed> : null}
      <Fixed kind="meta" colour="inkSecondary">{`${shortDate(period.startsOn)} – ${shortDate(period.endsOn, true)}`}</Fixed>
      <View style={{ flex: 1, justifyContent: "center", gap: space.loose }}>
        <Content page={page} season={season} period={period} tint={tint ?? "ink"} />
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.tight }}>
        <Fixed kind="heading" numberOfLines={1} style={{ flexShrink: 1 }}>{name}</Fixed>
        <Fixed kind="section" colour="inkSecondary">Rowing Pals</Fixed>
      </View>
    </View>
  );
}

function Fixed(props: React.ComponentProps<typeof Txt>) {
  return <Txt allowFontScaling={false} {...props} />;
}

function Content({ page, season, period, tint }: { page: WrappedPage; season: Season; period: Period; tint: keyof Colours }) {
  const hero = (value: string, label: string, note?: string) => (
    <View style={{ gap: space.caption }}>
      <Fixed kind="wrappedNumber" colour={tint} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>{value}</Fixed>
      <Fixed kind="body" colour="inkSecondary">{label}</Fixed>
      {note ? <Fixed kind="meta" colour="inkSecondary">{note}</Fixed> : null}
    </View>
  );
  if (isEmpty(season)) return hero("0", "metres so far", `Nothing logged in ${period.termId ? period.title : "these dates"} yet. Post a session and it starts here.`);
  const { pbs, place, trainedWith, zones } = season;
  switch (page) {
    case "season": return (
      <>
        {hero(metres(season.metres), "on the erg")}
        <Fixed>{`${plural(season.sessions, "session")} · ${plural(season.days, "day")} rowed`}</Fixed>
        {season.best2kMs === null ? null : <Fixed>{`Best 2k: ${duration(season.best2kMs)}`}</Fixed>}
      </>
    );
    case "totals": return (
      <>
        {hero(hoursOf(season.timeMs), "hours on the erg")}
        <Stat label="Metres" value={metres(season.metres)} />
        <Stat label="Sessions" value={String(season.sessions)} />
        <Stat label="Days rowed" value={String(season.days)} />
        {season.sessions > 0 ? <Stat label="A session, on average" value={metres(Math.floor(season.metres / season.sessions))} /> : null}
      </>
    );
    case "streaks": return (
      <>
        {hero(String(season.longestStreak), season.longestStreak === 1 ? "day, your longest streak" : "days in a row, your longest streak")}
        {season.biggestWeek ? <Stat label="Biggest week" value={`${shortDate(season.biggestWeek.start)} · ${metres(season.biggestWeek.metres)}`} /> : null}
        {season.busiestMonth ? <Stat label="Busiest month" value={`${monthName(season.busiestMonth.start)} · ${metres(season.busiestMonth.metres)}`} /> : null}
      </>
    );
    case "pbs": return (
      <>
        {hero(String(pbs.length), pbs.length === 1 ? "personal best" : "personal bests", pbs.length === 0 ? "No new PBs this time: the next test is yours." : undefined)}
        {pbs.slice(-4).map((pb, i) => <Stat key={i} label={pb.key} value={duration(pb.time_ms)} />)}
        {season.best2kMs === null ? null : <Stat label="Best 2k" value={duration(season.best2kMs)} />}
        {season.fasterMs === null ? null : <Fixed>{`${secondsOf(season.fasterMs)} faster than your best before`}</Fixed>}
      </>
    );
    case "crew": return (
      <>
        {place ? hero(ordinal(place.place), `of ${place.of} ${place.group} on metres`) : hero(String(trainedWith.length), trainedWith.length === 1 ? "crewmate tagged" : "crewmates tagged")}
        {trainedWith.length > 0 ? <Fixed kind="section" colour="inkSecondary">Trained with most</Fixed> : null}
        {trainedWith.map((mate) => <Stat key={mate.user_id} label={mate.name} value={plural(mate.sessions, "session")} />)}
        {season.challengesDone.length > 0 ? <Fixed kind="section" colour="inkSecondary">Challenges finished</Fixed> : null}
        {season.challengesDone.slice(0, 3).map((title, i) => <Fixed key={i} numberOfLines={2}>{`✓ ${title}`}</Fixed>)}
      </>
    );
    case "mix": {
      const longest = Math.max(1, ...zones.map((zone) => zone.time_ms));
      return (
        <>
          {hero(season.favouriteTime ?? "—", "when you row most")}
          {zones.slice(0, 5).map((zone) => (
            <View key={zone.zone} style={{ gap: space.caption }}>
              <Stat label={zone.zone} value={`${hoursOf(zone.time_ms)} h`} strong />
              <Bar fraction={zone.time_ms / longest} />
            </View>
          ))}
        </>
      );
    }
  }
}

function Stat({ label, value, strong = false }: { label: string; value: ReactNode; strong?: boolean }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: space.tight }}>
      <Fixed kind={strong ? "row" : "detail"} colour={strong ? "ink" : "inkSecondary"} numberOfLines={1} style={{ flexShrink: 1 }}>{label}</Fixed>
      <Fixed kind="row" numberOfLines={1}>{value}</Fixed>
    </View>
  );
}
