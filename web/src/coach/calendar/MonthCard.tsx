import { dayLabel, dayText, monthTitle, monthGrid, time, weekStart, weekdayNames } from "../rules/calendarRules";
import { visible } from "../rules/rowerCalendarRules";
import type { RowerDayChipModel } from "../rules/calendarTypes";
import { CalIcon, type CalIconName } from "./CalIcons";
import { chipsOn, isAwayFromToday } from "./calendarModel";
import type { MonthData } from "./calendarTypes";
import type { AgendaSession } from "./v2/weekAgenda";

/** Dots in a day before "+N". */
const MAX_DOTS = 3;

interface Props {
  data: MonthData;
  /** First day of the month shown. */
  month: Date;
  selected: Date;
  today: Date;
  onSelect: (day: Date) => void;
  onMonth: (by: number) => void;
  /** The web's month (decision 129): when given, every cell shows a dot for each session and the first one's answers, with the
   * full times and titles in its tooltip, so nothing is ever cut short. */
  sessionsOn?: (day: Date) => AgendaSession[];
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
export function MonthCard({ data, month, selected, today, onSelect, onMonth, sessionsOn }: Props) {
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
        {weekdayNames(startsOn).map((name) => <span key={name}>{name}</span>)}
      </div>
      <div className="cal-weeks">
        {weeks.map((week) => {
          const isOpen = week[0].getTime() === openWeek.getTime();
          return (
            <div key={dayText(week[0])} className={isOpen ? "cal-week cal-week-open" : "cal-week"} role="group" aria-label={isOpen ? "Open week" : undefined}>
              {week.map((day) => (
                <DayCell key={dayText(day)} data={data} day={day} month={month} selected={selected} today={today} isOpen={isOpen} onSelect={onSelect} sessionsOn={sessionsOn} />
              ))}
            </div>
          );
        })}
      </div>
      <div className="cal-key" aria-hidden="true">
        <span className="cal-key-item"><span className="cal-dot" />Session</span>
        <span className="cal-key-item"><span className="cal-dot cal-dot-race" />Race</span>
        <span className="cal-key-item"><CalIcon name="check" className="cal-key-tick" weight={2.6} />Available</span>
        <span className="cal-key-item">✕ Can’t</span>
        <span className="cal-key-item">? No answer</span>
      </div>
      <p className="cal-note">
        Weeks start on {startsOn === "monday" ? "Monday" : "Sunday"}: change it in Club → Season. Click a day to open its week.
      </p>
    </div>
  );
}

/** "06:30 Erg session, 13 available, 2 can't, 1 no answer": one session of the day in full, for the tooltip. */
const sessionText = (s: AgendaSession): string =>
  [[s.start ? time(s.start) : null, s.title].filter(Boolean).join(" "), s.asksAvailability ? `${s.coming} available, ${s.cant} can’t, ${s.noAnswer} no answer` : null]
    .filter(Boolean).join(", ");

/** Up to three dots, one per session, then the first asked session's answers. */
function DayMarks({ sessions }: { sessions: AgendaSession[] }) {
  if (sessions.length === 0) return null;
  const asked = sessions.find((s) => s.asksAvailability);
  return (
    <span className="cal-lines">
      <span className="cal-dots" aria-hidden="true">
        {sessions.slice(0, MAX_DOTS).map((s) => <span key={s.id} className={s.look === "race" ? "cal-dot cal-dot-race" : "cal-dot"} />)}
        {sessions.length > MAX_DOTS && <span className="cal-chip-note num">+{sessions.length - MAX_DOTS}</span>}
      </span>
      {asked && <span className="cal-line num">✓{asked.coming} ✕{asked.cant} ?{asked.noAnswer}</span>}
    </span>
  );
}

function DayCell({ data, day, month, selected, today, isOpen, onSelect, sessionsOn }: {
  data: MonthData; day: Date; month: Date; selected: Date; today: Date; isOpen: boolean; onSelect: (day: Date) => void; sessionsOn?: (day: Date) => AgendaSession[];
}) {
  const chips = chipsOn(data, day);
  const isToday = sameDay(day, today);
  const isSelected = sameDay(day, selected);
  const inMonth = day.getMonth() === month.getMonth();
  const past = day < today;
  const { shown, overflow } = visible(chips);
  const cls = ["cal-day", isSelected ? "cal-day-selected" : "", isToday ? "cal-day-today" : "", inMonth ? "" : "cal-day-faint", past ? "cal-day-past" : ""].filter(Boolean).join(" ");
  const sessions = sessionsOn?.(day);
  const count = sessions?.length ?? chips.length;
  const detail = sessions?.map(sessionText).join("\n") || undefined;
  return (
    <button
      type="button"
      className={cls}
      aria-label={`${dayLabel(day)}${count > 0 ? `, ${count} ${count === 1 ? "session" : "sessions"}` : ""}`}
      title={detail}
      aria-current={isSelected ? "date" : undefined}
      onClick={() => onSelect(day)}
    >
      <span className="cal-day-number num">{day.getDate()}</span>
      {sessions && <DayMarks sessions={sessions} />}
      {!sessions && !isOpen && (
        <span className="cal-dots" aria-hidden="true">
          {shown.map((c, i) => <span key={i} className={c.kind.type === "race" ? "cal-dot cal-dot-race" : "cal-dot"} />)}
        </span>
      )}
      {!sessions && isOpen && (
        <span className="cal-chips">
          {shown.map((c, i) => <Chip key={i} chip={c} past={past} />)}
          {overflow > 0 && <span className="cal-chip-note num">+{overflow}</span>}
          {count === 0 && inMonth && <span className="cal-chip-note">Rest</span>}
        </span>
      )}
    </button>
  );
}
