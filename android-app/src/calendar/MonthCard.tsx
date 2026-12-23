import { View } from "react-native";
import { dayLabel, dayText, monthTitle, monthWeeks, weekdayInitials } from "@web/coach/rules/calendarRules";
import type { RowerChipMark, RowerDayChipModel } from "@web/coach/rules/calendarTypes";
import { maxChips, visible } from "@web/coach/rules/rowerCalendarRules";
import { TextButton } from "@/design/Buttons";
import { Glass } from "@/design/Glass";
import { useHints } from "@/design/Hint";
import { Icon, type IconName } from "@/design/Icon";
import { Press } from "@/design/Press";
import { useColours } from "@/design/theme";
import { icon as iconSize, month as sizes, radius, size, space, type Colours } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { plural } from "@/lib/format";
import type { Answered, CalendarData } from "./calendarService";
import { chipsFor, onDay, type Day } from "./month";
import type { Calendar } from "./useCalendar";

const markLook: Partial<Record<RowerChipMark["type"], { icon: IconName; colour: keyof Colours }>> = {
  available: { icon: "check", colour: "success" }, attended: { icon: "check", colour: "success" }, cant: { icon: "close", colour: "error" }, missed: { icon: "close", colour: "error" },
};

function Ring() {
  const colours = useColours();
  return <View style={{ width: sizes.ring, height: sizes.ring, borderRadius: radius.full, borderWidth: sizes.ringLine, borderColor: colours.inkFaint }} />;
}

function Chip({ chip, isPast }: { chip: RowerDayChipModel; isPast: boolean }) {
  const colours = useColours();
  const isRace = chip.kind.type === "race";
  const icon: IconName = chip.kind.type === "race" ? "flag" : chip.kind.icon;
  const look = markLook[chip.mark.type];
  const top = isRace ? "Race" : chip.time ?? (icon === "calendar" ? "Event" : "Any time");
  return (
    <View style={{ minHeight: sizes.chip, alignItems: "center", justifyContent: "center", gap: space.hair, borderRadius: radius.chip, backgroundColor: isPast ? colours.raised : isRace ? colours.rankSoft : colours.brandSoft, opacity: isPast ? sizes.past : 1 }}>
      <Txt kind="nav" colour={isPast ? "inkFaint" : "ink"} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1.1}>{top}</Txt>
      <View style={{ flexDirection: "row", alignItems: "center", gap: sizes.dotGap }}>
        <Icon name={icon} size={sizes.chipIcon} colour={isPast ? "inkFaint" : isRace ? "rank" : "brand"} />
        {look ? <Icon name={look.icon} size={sizes.chipMark} colour={look.colour} /> : chip.mark.type === "open" ? <Ring /> : null}
      </View>
    </View>
  );
}

/** "Thu 24 Dec, 2 sessions: 06:30 available, 17:30 not answered". */
function spoken(date: Date, day: Day, chips: RowerDayChipModel[], isKnown: boolean): string {
  if (!isKnown) return dayLabel(date);
  if (day.count === 0) return `${dayLabel(date)}, nothing on`;
  const says: Partial<Record<RowerChipMark["type"], string>> = { available: "available", cant: "can’t", open: "not answered", attended: "attended", missed: "missed" };
  const each = chips.map((chip) => [chip.kind.type === "race" ? "race" : chip.time ?? "event", says[chip.mark.type]].filter(Boolean).join(" "));
  return `${dayLabel(date)}, ${plural(day.count, "session")}: ${each.join(", ")}`;
}

type DayProps = { date: Date; data: CalendarData | null; answers: Record<string, Answered>; isOpen: boolean; isKnown: boolean; isSelected: boolean; isInMonth: boolean; onPress: () => void };

function DayColumn({ date, data, answers, isOpen, isKnown, isSelected, isInMonth, onPress }: DayProps) {
  const colours = useColours();
  const now = new Date();
  const text = dayText(date);
  const isToday = text === dayText(now);
  const isPast = text < dayText(now);
  const day = data && isKnown ? onDay(data, date) : null;
  const chips = data && day ? chipsFor(day, answers, data, date, now) : [];
  const { shown, overflow } = visible(chips);
  return (
    <Press onPress={onPress} outer={{ flex: 1 }} accessibilityState={{ selected: isSelected }} accessibilityLabel={day ? spoken(date, day, chips, isKnown) : dayLabel(date)}
      style={{ flex: 1, alignItems: "center", paddingVertical: space.caption, paddingHorizontal: space.hair / 2, borderRadius: sizes.dayRadius, backgroundColor: isSelected ? colours.raised : undefined, opacity: isInMonth ? 1 : sizes.otherMonth }}>
      <View style={{ width: sizes.number, height: sizes.number, borderRadius: radius.full, alignItems: "center", justifyContent: "center", backgroundColor: isSelected ? colours.brand : undefined, borderWidth: isToday && !isSelected ? sizes.todayRing : 0, borderColor: colours.brand }}>
        <Txt kind={isToday || isSelected ? "row" : "detail"} maxFontSizeMultiplier={1.2} colour={isSelected ? "onBrand" : isToday ? "brand" : isPast ? "inkFaint" : "ink"}>{date.getDate()}</Txt>
      </View>
      {isOpen ? (
        <View style={{ alignSelf: "stretch", gap: sizes.chipGap, paddingTop: sizes.dotRow, paddingHorizontal: space.hair / 2 }}>
          {shown.map((chip, index) => <Chip key={index} chip={chip} isPast={isPast} />)}
          {overflow > 0 ? <Txt kind="note" colour="inkFaint" style={{ textAlign: "center" }}>{`+${overflow}`}</Txt> : null}
          {day && chips.length === 0 && isInMonth ? <Txt kind="note" colour="inkFaint" style={{ textAlign: "center", paddingTop: space.caption }}>Rest</Txt> : null}
        </View>
      ) : (
        <View style={{ flexDirection: "row", alignItems: "center", gap: sizes.dotGap, height: sizes.dotRow }}>
          {chips.slice(0, maxChips).map((chip, index) => <View key={index} style={{ width: sizes.dot, height: sizes.dot, borderRadius: radius.full, backgroundColor: chip.kind.type === "race" ? colours.rank : colours.brand, opacity: isPast ? sizes.pastDot : 1 }} />)}
        </View>
      )}
    </Press>
  );
}

function Arrow({ name, label, onPress }: { name: IconName; label: string; onPress: () => void }) {
  return (
    <Press onPress={onPress} accessibilityLabel={label} hitSlop={(size.tap - sizes.arrow) / 2}>
      <Glass radius={radius.full} style={{ width: sizes.arrow, height: sizes.arrow, alignItems: "center", justifyContent: "center" }}><Icon name={name} size={iconSize.small} colour="brand" /></Glass>
    </Press>
  );
}

function Key() {
  const colours = useColours();
  if (!useHints()) return null;
  const item = (label: string, mark: React.ReactNode) => <View key={label} style={{ flexDirection: "row", alignItems: "center", gap: space.caption }}>{mark}<Txt kind="label" colour="inkSecondary">{label}</Txt></View>;
  const dot = (colour: string) => <View style={{ width: size.dot, height: size.dot, borderRadius: radius.full, backgroundColor: colour }} />;
  return (
    <View importantForAccessibility="no-hide-descendants" style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", columnGap: space.loose, rowGap: space.caption, paddingTop: space.gap }}>
      {item("Session", dot(colours.brand))}
      {item("Race", dot(colours.rank))}
      {item("Available", <Icon name="check" size={sizes.chipIcon} colour="success" />)}
      {item("Can’t", <Icon name="close" size={sizes.chipIcon} colour="error" />)}
      {item("Not answered", <Ring />)}
    </View>
  );
}

/** The month, with one of its weeks opened to show each day's sessions. Tapping a day opens its week. */
export function MonthCard({ calendar }: { calendar: Calendar }) {
  const colours = useColours();
  const { data, month, selected, openWeek, startsOn } = calendar;
  return (
    <View style={{ padding: space.tight, borderRadius: radius.card, borderWidth: size.hairline, borderColor: colours.cardEdge, backgroundColor: colours.card }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.tight, minHeight: size.tap, paddingLeft: space.tight }}>
        <Txt kind="heading" accessibilityRole="header" style={{ flex: 1 }}>{monthTitle(month)}</Txt>
        {calendar.isAway ? <TextButton title="Today" onPress={calendar.goToToday} /> : null}
        <Arrow name="chevronLeft" label="Previous month" onPress={() => calendar.moveMonth(-1)} />
        <Arrow name="chevronRight" label="Next month" onPress={() => calendar.moveMonth(1)} />
      </View>
      <View importantForAccessibility="no-hide-descendants" style={{ flexDirection: "row", paddingVertical: space.caption }}>
        {weekdayInitials(startsOn).map((letter, index) => <Txt key={index} kind="labelStrong" colour="inkFaint" style={{ flex: 1, textAlign: "center" }}>{letter}</Txt>)}
      </View>
      <View style={{ gap: space.hair }}>
        {monthWeeks(month, startsOn).map((week) => {
          const isOpen = week[0].getTime() === openWeek.getTime();
          return (
            <View key={dayText(week[0])} style={{ flexDirection: "row", minHeight: sizes.week, paddingBottom: isOpen ? sizes.foot : 0, borderRadius: sizes.weekRadius, borderWidth: size.hairline, borderColor: isOpen ? colours.cardEdge : "transparent", backgroundColor: isOpen ? colours.ground : undefined }}>
              {week.map((date) => (
                <DayColumn key={dayText(date)} date={date} data={data} answers={calendar.answers} isOpen={isOpen} isKnown={calendar.knows(date)} isSelected={isOpen && dayText(date) === dayText(selected)}
                  isInMonth={date.getMonth() === month.getMonth()} onPress={() => calendar.select(date)} />
              ))}
            </View>
          );
        })}
      </View>
      <Key />
    </View>
  );
}
