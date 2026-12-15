import { dayLabel, dayText, monthTitle, monthGrid, weekStart, weekdayInitials } from "../rules/calendarRules";
import { visible } from "../rules/rowerCalendarRules";
import type { RowerDayChipModel } from "../rules/calendarTypes";
import { clickOrTap } from "../shared/display";
import { useVersion } from "../version/VersionContext";
import { CalIcon, type CalIconName } from "./CalIcons";
import { chipsOn, isAwayFromToday } from "./calendarModel";
import type { MonthData } from "./calendarTypes";

interface Props {
  data: MonthData;
  /** First day of the month shown. */
  month: Date;
  selected: Date;
  today: Date;
  onSelect: (day: Date) => void;
  onMonth: (by: number) => void;
  /** The new version's taller cells: when given, each cell lists these lines ("06:30 Water ✓13") in place of the dots and chips. */
  linesOn?: (day: Date) => string[];
}

const sameDay = (a: Date, b: Date) => dayText(a) === dayText(b);

function chipLabel(chip: RowerDayChipModel): string {
  const top = chipTop(chip);
  return chip.mark.type === "availableCount" ? `${top}, ${chip.mark.count} available` : top;
}

function chipTop(chip: RowerDayChipModel): string {
  if (chip.kind.type === "race") return "Race";
  if (chip.time) return chip.time;
  return chip.kind.icon === "calendar" ? "Event" : "Any time";
}

function chipIcon(chip: RowerDayChipModel): CalIconName {
  return chip.kind.type === "race" ? "flag" : chip.kind.icon;
}

/** One chip in a day of the open week (decision 115): the start time (or "Race") over the session's icon and how many said
 * Available. Brand for sessions, rank gold for a race; quieter once past. */
function Chip({ chip, past }: { chip: RowerDayChipModel; past: boolean }) {
  const race = chip.kind.type === "race";
  const cls = ["cal-chip", race ? "cal-chip-race" : "", past ? "cal-chip-past" : ""].filter(Boolean).join(" ");
  return (
    <span className={cls} aria-label={chipLabel(chip)} role="img">
      <span className="cal-chip-top num">{chipTop(chip)}</span>
      <span className="cal-chip-mark">
        <CalIcon name={chipIcon(chip)} className="cal-chip-icon" />
        {chip.mark.type === "availableCount" && (
          <span className="cal-chip-count num">
            <CalIcon name="check" className="cal-chip-tick" weight={2.6} />
            {chip.mark.count}
          </span>
        )}
      </span>
    </span>
  );
}

/** The month with the chosen day's week opened (decision 122): the month and its arrows (Today when away from this week),
 * the weekday letters in the club's order, the weeks with one opened into chips, and the key. */
export function MonthCard({ data, month, selected, today, onSelect, onMonth, linesOn }: Props) {
  const isNew = useVersion().version === "new";
  const startsOn = data.weekStartsOn;
  const weeks = monthGrid(month, startsOn);
  const openWeek = weekStart(selected, startsOn);
  const away = isAwayFromToday(selected, today, startsOn);

  return (
    <div className="cal-month">
      <div className="cal-month-head">
        <h2 className="cal-month-title num">{monthTitle(month)}</h2>
        {away && (
          <button type="button" className="cal-text-button" onClick={() => onSelect(today)}>Today</button>
        )}
        <button type="button" className="cal-icon-button" aria-label="Previous month" title="Previous month" onClick={() => onMonth(-1)}>
          <CalIcon name="chevronLeft" />
        </button>
        <button type="button" className="cal-icon-button" aria-label="Next month" title="Next month" onClick={() => onMonth(1)}>
          <CalIcon name="chevronRight" />
        </button>
      </div>
      <div className="cal-week cal-initials" aria-hidden="true">
        {weekdayInitials(startsOn).map((letter, i) => <span key={i}>{letter}</span>)}
      </div>
      <div className="cal-weeks">
        {weeks.map((week) => {
          const isOpen = week[0].getTime() === openWeek.getTime();
          return (
            <div key={dayText(week[0])} className={isOpen ? "cal-week cal-week-open" : "cal-week"} role="group" aria-label={isOpen ? "Open week" : undefined}>
              {week.map((day) => (
                <DayCell key={dayText(day)} data={data} day={day} month={month} selected={selected} today={today} isOpen={isOpen} onSelect={onSelect} linesOn={linesOn} />
              ))}
            </div>
          );
        })}
      </div>
      <div className="cal-key" aria-hidden="true">
        <span className="cal-key-item"><span className="cal-dot" />Session</span>
        <span className="cal-key-item"><span className="cal-dot cal-dot-race" />Race</span>
        <span className="cal-key-item"><CalIcon name="check" className="cal-key-tick" weight={2.6} />Available</span>
      </div>
      <p className="cal-note">
        Weeks start on {startsOn === "monday" ? "Monday" : "Sunday"}: change it in Club → Season. {clickOrTap(isNew, "Click", "Tap")} a day to open its week.
      </p>
    </div>
  );
}

function DayCell({ data, day, month, selected, today, isOpen, onSelect, linesOn }: {
  data: MonthData; day: Date; month: Date; selected: Date; today: Date; isOpen: boolean; onSelect: (day: Date) => void; linesOn?: (day: Date) => string[];
}) {
  const chips = chipsOn(data, day);
  const isToday = sameDay(day, today);
  const isSelected = sameDay(day, selected);
  const inMonth = day.getMonth() === month.getMonth();
  const past = day < today;
  const { shown, overflow } = visible(chips);
  const cls = ["cal-day", isSelected ? "cal-day-selected" : "", isToday ? "cal-day-today" : "", inMonth ? "" : "cal-day-faint", past ? "cal-day-past" : ""].filter(Boolean).join(" ");
  const count = chips.length;
  return (
    <button
      type="button"
      className={cls}
      aria-label={`${dayLabel(day)}${count > 0 ? `, ${count} ${count === 1 ? "session" : "sessions"}` : ""}`}
      aria-current={isSelected ? "date" : undefined}
      onClick={() => onSelect(day)}
    >
      <span className="cal-day-number num">{day.getDate()}</span>
      {linesOn && (
        <span className="cal-lines">
          {linesOn(day).map((line, i) => <span key={i} className="cal-line num">{line}</span>)}
        </span>
      )}
      {!linesOn && !isOpen && (
        <span className="cal-dots" aria-hidden="true">
          {shown.map((c, i) => <span key={i} className={c.kind.type === "race" ? "cal-dot cal-dot-race" : "cal-dot"} />)}
        </span>
      )}
      {!linesOn && isOpen && (
        <span className="cal-chips">
          {shown.map((c, i) => <Chip key={i} chip={c} past={past} />)}
          {overflow > 0 && <span className="cal-chip-note num">+{overflow}</span>}
          {count === 0 && inMonth && <span className="cal-chip-note">Rest</span>}
        </span>
      )}
    </button>
  );
}
