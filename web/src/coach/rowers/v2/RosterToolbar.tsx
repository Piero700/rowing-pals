import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { PERIOD_CHOICES, earliestDay } from "../../compare/compareModel";
import { isoDay } from "../../predictions/predictionHistory";
import { dayLabel } from "../../rules/calendarRules";
import { LoadError } from "../../shared/LoadError";
import type { RosterPeriod } from "./useRosterPeriod";

/** The toolbar over the table: the filters (`children`), the period, and the table's own actions at the end. Under it, the
 *  days of Your dates and anything that stops a period showing. */
export function RosterToolbar({ period, today, actions, children }: { period: RosterPeriod; today: Date; actions: ReactNode; children: ReactNode }) {
  const { choice, choose, dates, setDates } = period;
  return (
    <>
      <div className="rt-toolbar">
        {children}
        <div className="cmp-period" role="group" aria-label="Period">
          {PERIOD_CHOICES.map((c) => (
            <button key={c.id} type="button" className="cmp-seg" aria-pressed={choice === c.id} onClick={() => choose(c.id)}>{c.label}</button>
          ))}
        </div>
        <div className="rt-actions">{actions}</div>
      </div>
      {choice === "dates" && (
        <div className="rt-toolbar">
          <label className="cmp-field">
            <span className="cmp-field-label">From</span>
            <input type="date" className="cmp-select num" value={dates.from} min={isoDay(earliestDay(today))} max={isoDay(today)} onChange={(e) => setDates({ ...dates, from: e.target.value })} />
          </label>
          <label className="cmp-field">
            <span className="cmp-field-label">To</span>
            <input type="date" className="cmp-select num" value={dates.to} min={isoDay(earliestDay(today))} onChange={(e) => setDates({ ...dates, to: e.target.value })} />
          </label>
        </div>
      )}
      {period.problem && <p className="cal-error" role="alert">{period.problem}</p>}
      {period.clamped && <p className="cal-note num">{`Counted to today, ${dayLabel(today)}: nothing after today is in yet.`}</p>}
      {period.termsError !== null && <LoadError what="your club’s terms" detail={period.termsError} onRetry={period.retryTerms} />}
      {period.noTerm && <p className="cal-note">Your club has no term yet. Add one in <Link to="/club#season">Club → Season</Link>.</p>}
    </>
  );
}
