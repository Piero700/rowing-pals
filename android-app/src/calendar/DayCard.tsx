import { router } from "expo-router";
import type { ReactNode } from "react";
import { View } from "react-native";
import { addDays, canAnswer, dayLabel, dayText, eventDays } from "@web/coach/rules/calendarRules";
import type { Practice } from "@web/coach/rules/calendarTypes";
import { summary } from "@web/coach/rules/planRules";
import { workoutsInside, workoutStart } from "@web/coach/rules/practiceFold";
import { Icon } from "@/design/Icon";
import { Press } from "@/design/Press";
import { useColours } from "@/design/theme";
import { icon as iconSize, month as sizes, radius, size, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { clock } from "@/lib/dates";
import { plural } from "@/lib/format";
import { AnswerControl } from "./AnswerControl";
import { titleOf, type CalendarEvent, type SetWorkout, type WaterItem } from "./calendarService";
import { boatsLine, mySeatLine, onDay, othersLine, waterIn } from "./month";
import type { Calendar } from "./useCalendar";

export function CalendarCard({ children }: { children: ReactNode }) {
  const colours = useColours();
  return <View style={{ paddingHorizontal: space.card, borderRadius: radius.card, borderWidth: size.hairline, borderColor: colours.cardEdge, backgroundColor: colours.card }}>{children}</View>;
}

function Times({ start, end }: { start: Date | null; end?: Date }) {
  return (
    <View style={{ width: sizes.timeColumn }}>
      <Txt kind="row" maxFontSizeMultiplier={1.1}>{start ? clock(start) : ""}</Txt>
      {end ? <Txt kind="label" colour="inkSecondary" maxFontSizeMultiplier={1.1}>{clock(end)}</Txt> : null}
    </View>
  );
}

const across = { flexDirection: "row", alignItems: "center", gap: space.gap } as const;

function PracticeRow({ practice, calendar }: { practice: Practice; calendar: Calendar }) {
  const { data } = calendar;
  const held = calendar.answers[practice.id];
  const workouts = data ? workoutsInside(practice, data.workouts) : [];
  const detail = [practice.place, summary(practice)].filter(Boolean).join(" · ");
  const title = titleOf(practice);
  return (
    <View style={{ gap: space.chip, paddingVertical: space.loose }}>
      <View style={across}>
        <Press outer={{ flex: 1 }} style={across} onPress={() => router.push({ pathname: "/practice/[id]", params: { id: practice.id } })}
          accessibilityLabel={[`${clock(practice.startsAt)} to ${clock(practice.endsAt)}`, title, detail, ...workouts.map((workout) => `Workout: ${workout.title}`)].filter(Boolean).join(", ")}>
          <Times start={practice.startsAt} end={practice.endsAt} />
          <View style={{ flex: 1, minHeight: size.tap, justifyContent: "center" }}>
            <Txt kind="row">{title}</Txt>
            {detail ? <Txt kind="label" colour="inkSecondary">{detail}</Txt> : null}
            {workouts.map((workout) => <Txt key={workout.id} kind="label" colour="brand">{`Workout: ${workout.title}`}</Txt>)}
          </View>
        </Press>
        <AnswerControl label={`Your answer for ${title}, ${clock(practice.startsAt)}`} answer={held?.answer ?? null} disabled={!canAnswer(practice, new Date())} onChange={(answer) => void calendar.answer(practice, answer)} />
      </View>
      {data ? waterIn(data, practice).map((item) => <BoatsLine key={item.session.id} item={item} />) : null}
      {held?.reason ? <Txt kind="label" colour="inkSecondary">{`“${held.reason}” · only your coaches see this`}</Txt> : null}
    </View>
  );
}

const openWater = (id: string) => router.push({ pathname: "/water/[id]", params: { id } });

/** Boats planned for a practice sit under it, with a tap of their own. */
function BoatsLine({ item }: { item: WaterItem }) {
  const seat = mySeatLine(item);
  const others = othersLine(item);
  return (
    <Press onPress={() => openWater(item.session.id)} accessibilityLabel={["Boats", seat ?? "Boats planned", others].filter(Boolean).join(". ")} style={[across, { gap: space.tight, minHeight: size.tap }]}>
      <Icon name="boat" size={iconSize.small} colour={seat ? "brand" : "inkSecondary"} />
      <View style={{ flex: 1 }}>
        <Txt kind="label" colour={seat ? "brand" : "inkSecondary"}>{seat ?? "Boats planned"}</Txt>
        {others ? <Txt kind="label" colour="inkSecondary">{others}</Txt> : null}
      </View>
      <Icon name="chevronRight" size={iconSize.small} colour="inkFaint" />
    </Press>
  );
}

function WorkoutRow({ workout }: { workout: SetWorkout }) {
  return (
    <View style={[across, { minHeight: size.listRow, paddingVertical: space.loose }]}>
      <Times start={workoutStart(workout)} />
      <View style={{ flex: 1 }}>
        <Txt kind="row">{`Workout: ${workout.title}`}</Txt>
        <Txt kind="label" colour="inkSecondary">From your coach</Txt>
      </View>
    </View>
  );
}

function WaterRow({ item }: { item: WaterItem }) {
  const colours = useColours();
  const seat = mySeatLine(item);
  const others = othersLine(item);
  return (
    <Press onPress={() => openWater(item.session.id)} accessibilityLabel={[clock(item.session.startsAt), item.session.title, seat ?? boatsLine(item.boatCount), others].filter(Boolean).join(", ")}
      style={[across, { minHeight: size.listRow, paddingVertical: space.loose }]}>
      <Times start={item.session.startsAt} end={item.session.endsAt} />
      <View style={{ flex: 1 }}>
        <Txt kind="row">{item.session.title}</Txt>
        <Txt kind="label" colour={seat ? "brand" : "inkSecondary"}>{seat ?? boatsLine(item.boatCount)}</Txt>
        {others ? <Txt kind="label" colour="inkSecondary">{others}</Txt> : null}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.caption, paddingHorizontal: space.tight, paddingVertical: space.hair, borderRadius: radius.full, backgroundColor: colours.brandSoft }}>
        <Icon name="water" size={iconSize.chip} colour="brand" />
        <Txt kind="labelStrong" colour="brand">Water</Txt>
      </View>
    </Press>
  );
}

export function EventRow({ event, calendar }: { event: CalendarEvent; calendar: Calendar }) {
  const colours = useColours();
  const isRace = event.kind === "race";
  const question = isRace ? "Can you race?" : "Can you come?";
  const when = [eventDays(event), event.place].filter(Boolean).join(" · ");
  return (
    <View style={{ gap: space.gap, paddingVertical: space.loose }}>
      <Press onPress={() => router.push({ pathname: "/event/[id]", params: { id: event.id } })} accessibilityLabel={[isRace ? "Race" : "Event", event.name, when, event.note].filter(Boolean).join(", ")} style={[across, { gap: space.loose }]}>
        <View style={{ width: sizes.iconTile, height: sizes.iconTile, borderRadius: radius.panel, alignItems: "center", justifyContent: "center", backgroundColor: isRace ? colours.rankSoft : colours.raised }}>
          <Icon name={isRace ? "flag" : "calendar"} colour={isRace ? "rank" : "ink"} />
        </View>
        <View style={{ flex: 1 }}>
          <Txt kind="row">{event.name}</Txt>
          <Txt kind="label" colour="inkSecondary">{when}</Txt>
          {event.note ? <Txt kind="label" colour="inkSecondary">{event.note}</Txt> : null}
        </View>
        <Icon name="chevronRight" size={iconSize.small} colour="inkSecondary" />
      </Press>
      {event.asksAvailability ? (
        <View style={[across, { justifyContent: "space-between" }]}>
          <Txt kind="meta" colour="inkSecondary" style={{ flex: 1 }}>{question}</Txt>
          <AnswerControl label={`${question} ${event.name}`} answer={calendar.answers[event.id]?.answer ?? null} disabled={event.lastDay < dayText(new Date())} onChange={(answer) => void calendar.answerEvent(event, answer)} />
        </View>
      ) : null}
    </View>
  );
}

function titleFor(day: Date, now: Date): string {
  if (dayText(day) === dayText(now)) return `Today · ${dayLabel(day)}`;
  return dayText(day) === dayText(addDays(now, 1)) ? `Tomorrow · ${dayLabel(day)}` : dayLabel(day);
}

/** The day picked in the month: everything on it, each with the answer it wants. */
export function DayCard({ calendar }: { calendar: Calendar }) {
  const colours = useColours();
  const { data, selected } = calendar;
  const now = new Date();
  if (!data || !calendar.knows(selected)) return null;
  const day = onDay(data, selected);
  const rows = [
    ...day.practices.map((practice) => <PracticeRow key={practice.id} practice={practice} calendar={calendar} />),
    ...day.workouts.map((workout) => <WorkoutRow key={workout.id} workout={workout} />),
    ...day.water.map((item) => <WaterRow key={item.session.id} item={item} />),
    ...day.events.map((event) => <EventRow key={event.id} event={event} calendar={calendar} />),
  ];
  return (
    <View style={{ gap: space.tight }}>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: space.tight, paddingHorizontal: space.caption }}>
        <Txt kind="heading" accessibilityRole="header" style={{ flex: 1 }}>{titleFor(selected, now)}</Txt>
        <Txt kind="meta" colour="inkSecondary">{day.count ? plural(day.count, "session") : "Nothing on"}</Txt>
      </View>
      <CalendarCard>
        {rows.length === 0 ? (
          <View style={{ minHeight: size.row, justifyContent: "center" }}><Txt colour="inkSecondary">{dayText(selected) < dayText(now) ? "No session on this day" : "Rest day · nothing on"}</Txt></View>
        ) : rows.map((row, index) => <View key={row.key} style={{ borderTopWidth: index ? size.hairline : 0, borderTopColor: colours.line }}>{row}</View>)}
      </CalendarCard>
    </View>
  );
}
