import { router } from "expo-router";
import { View } from "react-native";
import { addDays, dayLabel, dayText } from "@web/coach/rules/calendarRules";
import { GlassButton } from "@/design/Buttons";
import { Group } from "@/design/Grouped";
import { Hint } from "@/design/Hint";
import { Icon } from "@/design/Icon";
import { Press } from "@/design/Press";
import { useColours } from "@/design/theme";
import { icon as iconSize, radius, size, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { Bar } from "@/challenges/ChallengeBits";
import { clock } from "@/lib/dates";
import { onlyMyBoats, type CalendarData } from "./calendarService";
import { CalendarCard, DayCard, EventRow } from "./DayCard";
import { mySeatLine, othersLine } from "./month";
import { MonthCard } from "./MonthCard";
import type { Calendar } from "./useCalendar";

function Banner({ total, answered, onRest }: { total: number; answered: number; onRest: () => void }) {
  const colours = useColours();
  return (
    <View style={{ borderRadius: radius.card, backgroundColor: colours.card }}>
      <View style={{ gap: space.tight, padding: space.card, borderRadius: radius.card, borderWidth: size.hairline, borderColor: colours.cardEdge, backgroundColor: colours.brandSoft }}>
        <View style={{ gap: space.hair }}>
          <Txt kind="heading">Say which sessions you can make</Txt>
          <Txt kind="meta" colour="inkSecondary">{`${answered} of ${total} answered for this week and next.`}</Txt>
          <Hint kind="meta">Your coaches plan the week from your answers, so a week’s notice helps.</Hint>
        </View>
        <Bar fraction={answered / total} />
        {answered < total ? <GlassButton title={`Available for the other ${total - answered}`} leading={<Icon name="check" size={iconSize.small} />} onPress={onRest} /> : null}
      </View>
    </View>
  );
}

/** A cox sees which boats go out that week, whether or not they're in one. */
function CoxBoats({ data, calendar }: { data: CalendarData; calendar: Calendar }) {
  const end = addDays(calendar.openWeek, 7);
  const rows = data.water.filter((item) => item.session.startsAt >= calendar.openWeek && item.session.startsAt < end && (item.mine || item.others.length));
  return (
    <View style={{ gap: space.tight }}>
      <Group header={calendar.isAway ? "Boats that week" : "Boats this week"}>
        {rows.length === 0 ? <View style={{ minHeight: size.row, justifyContent: "center", paddingHorizontal: space.card }}><Txt kind="meta" colour="inkSecondary">{onlyMyBoats(data.viewer) ? "You’re not in a boat this week." : "No boats published for this week yet."}</Txt></View>
          : rows.map((item) => {
            const seat = mySeatLine(item);
            const others = othersLine(item);
            const title = `${dayLabel(item.session.startsAt)} · ${clock(item.session.startsAt)} · ${item.session.title}`;
            return (
              <Press key={item.session.id} onPress={() => router.push({ pathname: "/water/[id]", params: { id: item.session.id } })} accessibilityLabel={[title, seat, others].filter(Boolean).join(", ")}
                style={{ flexDirection: "row", alignItems: "center", gap: space.tight, minHeight: size.listRow, paddingHorizontal: space.card, paddingVertical: space.tight }}>
                <View style={{ flex: 1 }}>
                  <Txt kind="row">{title}</Txt>
                  {seat ? <Txt kind="label" colour="brand">{seat}</Txt> : null}
                  {others ? <Txt kind="label" colour="inkSecondary">{others}</Txt> : null}
                </View>
                <Icon name="chevronRight" size={iconSize.small} colour="inkFaint" />
              </Press>
            );
          })}
      </Group>
    </View>
  );
}

export function CalendarView({ data, calendar }: { data: CalendarData; calendar: Calendar }) {
  const { banner } = calendar;
  const coming = data.events.filter((event) => event.lastDay >= dayText(new Date()));
  const whose = data.viewer.clubName ? `${data.viewer.clubName}’s weeks` : "Weeks";
  const isEmpty = data.practices.length === 0 && data.workouts.length === 0 && data.water.length === 0;
  return (
    <>
      {banner && banner.total > 0 ? <Banner total={banner.total} answered={banner.answered} onRest={() => void calendar.answerRest()} /> : isEmpty ? (
        <View style={{ paddingHorizontal: space.caption }}>
          <Txt kind="meta" colour="inkSecondary">No sessions set for you yet.</Txt>
          <Hint kind="meta">When your coaches add sessions, they show here.</Hint>
        </View>
      ) : null}
      <MonthCard calendar={calendar} />
      <View style={{ paddingHorizontal: space.caption }}><Hint kind="meta">{`${whose} start on ${data.startsOn === "sunday" ? "Sunday" : "Monday"}. Tap a week to open it.`}</Hint></View>
      <DayCard calendar={calendar} />
      {data.viewer.side === "cox" ? <CoxBoats data={data} calendar={calendar} /> : null}
      {coming.length ? (
        <View style={{ gap: space.tight }}>
          <Txt kind="heading" accessibilityRole="header" style={{ paddingHorizontal: space.caption }}>Races and events</Txt>
          {coming.map((event) => <CalendarCard key={event.id}><EventRow event={event} calendar={calendar} /></CalendarCard>)}
        </View>
      ) : null}
      <View style={{ paddingHorizontal: space.caption }}><Hint kind="meta">You can change an answer until the session starts. Your coaches see it straight away.</Hint></View>
    </>
  );
}
