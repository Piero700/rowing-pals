// What every Calendar form shares (decision 136): a heading that names the day, Close and the one filled button always in
// view at its foot, and the draft it shows the week beside it.
import { createContext, useCallback, useContext, useEffect, useRef, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { dayLabel, dayText } from "../../rules/calendarRules";
import { withWeekQuery } from "../../shared/coachFilter";
import { links } from "../calendarLinks";
import type { AgendaSession } from "./weekAgenda";

/** What is being added or changed, as the week shows it: a dashed card on its day. */
export interface FormDraft {
  /** The session or event being changed; null for a new one. */
  id: string | null;
  day: Date;
  /** "06:30", or null when it has no time. */
  start: string | null;
  title: string;
  look: AgendaSession["look"];
  /** Its card shows: it is new, or its day or time has changed. */
  moved: boolean;
}

/** The week beside the form listens here; without one (a narrow window) the draft goes nowhere. */
export const FormDraftContext = createContext<((draft: FormDraft | null) => void) | null>(null);

/** Keeps the week's dashed card in step with the form. `null` while it loads. */
export function useFormDraft(draft: FormDraft | null): void {
  const show = useContext(FormDraftContext);
  const latest = useRef(draft);
  latest.current = draft;
  const key = draft && [draft.id, dayText(draft.day), draft.start, draft.title, draft.look, draft.moved].join("|");
  useEffect(() => {
    show?.(latest.current);
  }, [show, key]);
  useEffect(() => () => show?.(null), [show]);
}

/** The address of a day's week, in the view (week or month) and with the filter the form was opened from. */
export function useWeekLink(): (day: Date) => string {
  const { search } = useLocation();
  return useCallback((day: Date) => withWeekQuery(links.day(day), search), [search]);
}

/** "New outing · Tue 15 Dec". The keyboard starts here: what opened the form has gone. */
export function FormHead({ title, day }: { title: string; day: Date | null }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (document.activeElement === document.body) heading.current?.focus({ preventScroll: true });
  }, []);
  return (
    <div className="fp-head">
      <h1 ref={heading} tabIndex={-1}>{title}</h1>
      {day && <p className="fp-day num">{dayLabel(day)}</p>}
    </div>
  );
}

/** Close, and Add outing or Save changes, always in view under the form. `summary` says who it reaches. */
export function FormFoot({ to, action, disabled, onAction, summary, children }: {
  to: string; action: string; disabled: boolean; onAction: () => void; summary?: string | null;
  /** What stops it being saved. */
  children?: ReactNode;
}) {
  return (
    <div className="fp-foot">
      {children}
      {summary && <p className="notify-summary num" aria-live="polite">{summary}</p>}
      <div className="fp-buttons">
        <Link className="fp-button" to={to}>Close</Link>
        <button type="button" className="fp-button d-primary" disabled={disabled} onClick={onAction}>{action}</button>
      </div>
    </div>
  );
}
