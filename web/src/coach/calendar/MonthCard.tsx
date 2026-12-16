import { useEffect, useRef, type ReactNode } from "react";
import { dayLabel, dayText, monthTitle, monthGrid, time, weekStart, weekdayNames } from "../rules/calendarRules";
import { AddMenu } from "./AddMenu";
import { CalIcon } from "./CalIcons";
import { isAwayFromToday } from "./calendarModel";
import type { MonthData } from "./calendarTypes";
import { DraftCard } from "./v2/DraftCard";
import type { FormDraft } from "./v2/FormPanel";
import { SessionCard } from "./v2/WeekBoard";
import type { AgendaSession } from "./v2/weekAgenda";

/** Dots in a day before "+N". */
const MAX_DOTS = 3;
/** From this column on, a day's Add menu opens leftwards so it stays in the window. */
const MENU_FLIPS_AT = 4;

interface Props {
  data: Pick<MonthData, "weekStartsOn">;
  /** First day of the month shown. */
  month: Date;
  /** Its week is the open one. */
  selected: Date;
  today: Date;
  /** A day was picked: its week opens, here in the month (decision 136). */
  onSelect: (day: Date) => void;
  onMonth: (by: number) => void;
  sessionsOn: (day: Date) => AgendaSession[];
  /** A session of the open week was picked. */
  onPick: (id: string) => void;
  selectedId?: string | null;
  draft?: FormDraft | null;
  /** A panel is open beside it. */
  beside?: boolean;
}

const sameDay = (a: Date, b: Date) => dayText(a) === dayText(b);

/** The month with the chosen day's week opened (decisions 122, 136): the open week shows its sessions as the week's cards,
 * every other day a dot for each and the first one's answers, with the full times and titles in its tooltip. Picking a day
 * opens its week and closes the last one. */
export function MonthCard({ data, month, selected, today, onSelect, onMonth, sessionsOn, onPick, selectedId = null, draft = null, beside = false }: Props) {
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
      <div className={beside ? "cal-month-grid cal-month-beside" : "cal-month-grid"}>
        <div className="cal-week cal-initials" aria-hidden="true">
          {weekdayNames(startsOn).map((name) => <span key={name}>{name}</span>)}
        </div>
        <div className="cal-weeks">
          {weeks.map((week) => {
            const isOpen = week[0].getTime() === openWeek.getTime();
            return (
              <div key={dayText(week[0])} className={isOpen ? "cal-week cal-week-open" : "cal-week"} role="group" aria-label={isOpen ? "Open week" : undefined}>
                {week.map((day, i) => {
                  const cell = { day, sessions: sessionsOn(day), inMonth: day.getMonth() === month.getMonth(), isToday: sameDay(day, today), past: day < today, isSelected: sameDay(day, selected), onSelect };
                  return isOpen
                    ? <OpenDay key={dayText(day)} {...cell} draft={draft && sameDay(day, draft.day) ? draft : null} selectedId={draft ? draft.id : selectedId} onPick={onPick}
                        add={!beside && <AddMenu day={day} compact opens={i < MENU_FLIPS_AT ? "right" : "left"} />} />
                    : <ClosedDay key={dayText(day)} {...cell} />;
                })}
              </div>
            );
          })}
        </div>
      </div>
      <div className="cal-key" aria-hidden="true">
        <span className="cal-key-item"><span className="cal-dot" />Session</span>
        <span className="cal-key-item"><span className="cal-dot cal-dot-race" />Race</span>
        <span className="cal-key-item"><CalIcon name="check" className="cal-key-tick" weight={2.6} />Available</span>
        <span className="cal-key-item">✕ Can’t</span>
        <span className="cal-key-item">? No answer</span>
      </div>
      <p className="cal-note">
        Weeks start on {startsOn === "monday" ? "Monday" : "Sunday"}: change it in Club → Season. Click a week to open it.
      </p>
    </div>
  );
}

interface DayProps {
  day: Date; sessions: AgendaSession[]; inMonth: boolean; isToday: boolean; past: boolean; isSelected: boolean; onSelect: (day: Date) => void;
}

const dayClass = (d: DayProps, ...more: string[]) =>
  ["cal-day", d.isSelected ? "cal-day-selected" : "", d.isToday ? "cal-day-today" : "", d.inMonth ? "" : "cal-day-faint", d.past ? "cal-day-past" : "", ...more].filter(Boolean).join(" ");
/** The day's sessions that are on. */
const on = (d: DayProps) => d.sessions.filter((s) => !s.cancelled);
const dayName = (d: DayProps) => `${dayLabel(d.day)}${on(d).length > 0 ? `, ${on(d).length} ${on(d).length === 1 ? "session" : "sessions"}` : ""}`;

/** "06:30 Erg session, 13 available, 2 can't, 1 no answer": one session of the day in full, for the tooltip. */
const sessionText = (s: AgendaSession): string =>
  [[s.start ? time(s.start) : null, s.title].filter(Boolean).join(" "), s.asksAvailability ? `${s.coming} available, ${s.cant} can’t, ${s.noAnswer} no answer` : null]
    .filter(Boolean).join(", ");

/** A day of a week that isn't open: up to three dots, one per session, then the first asked session's answers. */
function ClosedDay(d: DayProps) {
  const sessions = on(d);
  const asked = sessions.find((s) => s.asksAvailability);
  return (
    <button type="button" className={dayClass(d)} data-day={dayText(d.day)} aria-label={dayName(d)} title={sessions.map(sessionText).join("\n") || undefined} onClick={() => d.onSelect(d.day)}>
      <span className="cal-day-number num">{d.day.getDate()}</span>
      {sessions.length > 0 && (
        <span className="cal-lines">
          <span className="cal-dots" aria-hidden="true">
            {sessions.slice(0, MAX_DOTS).map((s) => <span key={s.id} className={s.look === "race" ? "cal-dot cal-dot-race" : "cal-dot"} />)}
            {sessions.length > MAX_DOTS && <span className="cal-chip-note num">+{sessions.length - MAX_DOTS}</span>}
          </span>
          {asked && <span className="cal-line num">✓{asked.coming} ✕{asked.cant} ?{asked.noAnswer}</span>}
        </span>
      )}
    </button>
  );
}

/** A day of the open week: its number, + and its sessions. */
function OpenDay({ add, draft, selectedId, onPick, ...d }: DayProps & { add: ReactNode; draft: FormDraft | null; selectedId: string | null; onPick: (id: string) => void }) {
  const root = useRef<HTMLDivElement>(null);
  const lit = draft !== null;
  useEffect(() => {
    if (lit) root.current?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [lit]);
  return (
    <div ref={root} className={dayClass(d, "cal-day-open", lit ? "cal-day-lit" : "")}>
      <div className="cal-day-top">
        <button type="button" className="cal-day-pick" data-day={dayText(d.day)} aria-label={dayName(d)} aria-current={d.isSelected ? "date" : undefined} onClick={() => d.onSelect(d.day)}>
          <span className="cal-day-number num">{d.day.getDate()}</span>
        </button>
        {add}
      </div>
      {d.sessions.map((s) => <SessionCard key={s.id} session={s} selected={s.id === selectedId} onPick={onPick} />)}
      {draft?.moved && <DraftCard draft={draft} />}
    </div>
  );
}
