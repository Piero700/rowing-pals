import { useState } from "react";
import { Pressable, View } from "react-native";
import { Hint } from "@/design/Hint";
import { useColours } from "@/design/theme";
import { profile, size, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { grouped, metres, plural } from "@/lib/format";
import { Panel } from "./ProfileBits";
import { axisTop, compactAxis, countPosted, type GridDay, type Week } from "./profileRules";

const dayMonth = (date: Date) => date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });

export function VolumeChart({ weeks }: { weeks: readonly Week[] }) {
  const colours = useColours();
  const [chosen, setChosen] = useState(weeks.length - 1);
  const shown = weeks[chosen] ?? weeks[weeks.length - 1];
  const top = axisTop(weeks.map((week) => week.metres));
  return (
    <Panel>
      <View accessible style={{ gap: space.caption }}>
        <Txt kind="metaStrong" colour="inkSecondary">{shown.isNow ? "This week · In progress" : `Week of ${dayMonth(shown.start)}`}</Txt>
        <Txt kind="bigResult">{grouped(shown.metres)}<Txt kind="detail" colour="inkSecondary"> m</Txt></Txt>
      </View>
      <View style={{ flexDirection: "row", gap: space.tight, height: profile.volumeChart }}>
        <View importantForAccessibility="no-hide-descendants" style={{ width: profile.axis, justifyContent: "space-between" }}>
          {[top, top / 2, 0].map((value) => <Txt key={value} kind="note" colour="inkSecondary">{compactAxis(value)}</Txt>)}
        </View>
        <View style={{ flex: 1, flexDirection: "row", gap: profile.barGap, borderBottomWidth: size.hairline, borderBottomColor: colours.line }}>
          {weeks.map((week, index) => (
            <Pressable key={week.start.getTime()} accessibilityRole="button" accessibilityState={{ selected: week === shown }} accessibilityLabel={`Week of ${dayMonth(week.start)}, ${metres(week.metres)}`}
              onPress={() => setChosen(index)} style={{ flex: 1, justifyContent: "flex-end" }}>
              <View style={{
                height: `${(week.metres / top) * 100}%`, minHeight: week.metres > 0 ? size.stripBar : 0, borderTopLeftRadius: profile.barRadius, borderTopRightRadius: profile.barRadius,
                backgroundColor: week.isNow ? colours.records : colours.brand, opacity: week.isNow || week === shown ? 1 : profile.pastBar,
                borderWidth: week === shown && !week.isNow ? profile.shownRing : 0, borderBottomWidth: 0, borderColor: colours.ink,
              }} />
            </Pressable>
          ))}
        </View>
      </View>
      <View importantForAccessibility="no-hide-descendants" style={{ flexDirection: "row", justifyContent: "space-between", paddingLeft: profile.axis + space.tight }}>
        {[weeks[0], weeks[weeks.length / 2], weeks[weeks.length - 1]].map((week) => <Txt key={week.start.getTime()} kind="note" colour="inkSecondary">{dayMonth(week.start)}</Txt>)}
      </View>
      <Txt kind="label" colour="inkSecondary">Monday–Sunday · Tap a bar for the total</Txt>
    </Panel>
  );
}

const DAY_LETTERS = ["M", "T", "W", "T", "F", "S", "S"];
export function PostedDays({ days, streak, restsLeft }: { days: readonly (readonly GridDay[])[]; streak: number; restsLeft: number }) {
  const colours = useColours();
  const box = { flex: 1, aspectRatio: 1, borderRadius: profile.gridRadius } as const;
  const rests = `${plural(restsLeft, "rest day")} left this week`;
  const look = (posted: boolean, isToday: boolean) => ({ backgroundColor: posted ? colours.brand : colours.raised, borderWidth: isToday ? profile.todayRing : size.hairline, borderColor: isToday ? colours.records : posted ? colours.brand : colours.line });
  return (
    <Panel>
      <Hint kind="meta">Every coloured square is a day you posted a workout.</Hint>
      <View accessible accessibilityLabel={`${plural(countPosted(days), "day")} with a workout in the last 12 weeks`} style={{ gap: profile.gridGap }}>
        {days.map((row, index) => (
          <View key={index} style={{ flexDirection: "row", alignItems: "center", gap: profile.gridGap }}>
            <Txt kind="note" colour="inkSecondary" style={{ width: space.card }}>{DAY_LETTERS[index]}</Txt>
            {row.map((day, column) => <View key={column} style={[box, look(day.posted, day.isToday), { opacity: day.isAhead ? profile.ahead : 1 }]} />)}
          </View>
        ))}
      </View>
      <View importantForAccessibility="no-hide-descendants" style={{ flexDirection: "row", gap: space.card }}>
        {([["No post", false, false], ["Posted", true, false], ["Today", false, true]] as const).map(([label, posted, isToday]) => (
          <View key={label} style={{ flexDirection: "row", alignItems: "center", gap: space.caption }}>
            <View style={[{ width: profile.legend, height: profile.legend, borderRadius: profile.gridRadius / 2 }, look(posted, isToday)]} />
            <Txt kind="note" colour="inkSecondary">{label}</Txt>
          </View>
        ))}
      </View>
      <Txt kind="label" colour="inkSecondary">{streak > 0 ? `${streak}-day current streak · ${rests}` : `Post a workout to start a streak · ${rests}`}</Txt>
    </Panel>
  );
}
