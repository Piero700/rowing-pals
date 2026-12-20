import { useState } from "react";
import { dayDate, dayLabel } from "../coach/rules/calendarRules";
import type { EventAnswer, WeekItem } from "./buildWeek";
import { AnswerNote } from "./AnswerNote";
import { ReasonSheet } from "./ReasonSheet";
import { GoLink } from "../go/GoLink";

type Item = Extract<WeekItem, { kind: "event" }>;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const short = (day: string) => {
  const [, m, d] = day.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]}`;
};

export function EventRow({
  item,
  over,
  showDate = false,
  notes = false,
  raceLink = false,
  error,
  busy,
  onAnswer,
}: {
  item: Item;
  /** Its last day has passed, so the database takes no answer. */
  over: boolean;
  /** Under Coming up, where no day heading says when. */
  showDate?: boolean;
  /** Whether a note can go with Yes. */
  notes?: boolean;
  /** Show the race’s own page (getting there, before you race). */
  raceLink?: boolean;
  error: string | null;
  busy: boolean;
  onAnswer: (answer: EventAnswer | null, reason?: string) => Promise<boolean>;
}) {
  const { event } = item;
  const [askingReason, setAskingReason] = useState(false);
  const dates = event.firstDay !== event.lastDay ? `${short(event.firstDay)} – ${short(event.lastDay)}` : showDate ? dayLabel(dayDate(event.firstDay)) : null;
  const sub = [dates, event.place].filter(Boolean).join(" · ");

  return (
    <div className="week-row">
      <div className="week-row-head">
        <span className="week-title">
          {event.name}
          {sub && <span className="week-sub">{sub}</span>}
          {event.note && <span className="week-sub">{event.note}</span>}
        </span>
      </div>
      {event.asksAvailability && (
        <>
          <div className="week-actions">
            <span className="week-question">Can you race?</span>
            <button
              className={`week-pill${item.answer === "yes" ? " week-pill-on" : ""}`}
              type="button"
              aria-pressed={item.answer === "yes"}
              disabled={busy || over}
              onClick={() => void onAnswer(item.answer === "yes" ? null : "yes")}
            >
              Yes
            </button>
            <button
              className={`week-pill${item.answer === "no" ? " week-pill-off" : ""}`}
              type="button"
              aria-pressed={item.answer === "no"}
              disabled={busy || over}
              onClick={() => (item.answer === "no" ? void onAnswer(null) : setAskingReason(true))}
            >
              No
            </button>
          </div>
          {notes && item.answer === "yes" && !over && !askingReason && (
            <AnswerNote title={`Note about ${event.name}`} note={item.reason} busy={busy} onSave={(note) => onAnswer("yes", note)} />
          )}
          {over && <p className="week-sub week-closed">This event is over.</p>}
          {askingReason && !over && (
            <ReasonSheet
              title={`Can’t race ${event.name}`}
              initial={item.answer === "no" ? (item.reason ?? "") : ""}
              onCancel={() => setAskingReason(false)}
              onSave={(reason) => {
                setAskingReason(false);
                void onAnswer("no", reason);
              }}
            />
          )}
        </>
      )}
      {raceLink && event.isRace && (
        <GoLink className="week-text-button" to={`/race/${event.id}`}>
          Getting there and before you race
        </GoLink>
      )}
      {error && <p className="form-error week-error" role="alert">{error}</p>}
    </div>
  );
}
