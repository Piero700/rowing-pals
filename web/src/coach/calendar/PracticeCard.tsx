import { Link } from "react-router-dom";
import { dayText, repeatCaption, time } from "../rules/calendarRules";
import type { Practice } from "../rules/calendarTypes";
import { kindHasPlan } from "../rules/calendarTypes";
import { summary } from "../rules/planRules";
import { workoutStart } from "../rules/practiceFold";
import { CalIcon } from "./CalIcons";
import { links } from "./calendarLinks";
import { boatsLine, countsFor, squadText, waterIn, workoutsIn } from "./calendarModel";
import type { MonthData } from "./calendarTypes";

/** A row inside a practice's card for something planned in that practice (decision 123): its boats or a land session. */
function InsideLink({ to, icon, title, detail }: { to: string; icon: "boat" | "stopwatch"; title: string; detail: string }) {
  return (
    <Link className="cal-inside" to={to}>
      <CalIcon name={icon} className="cal-icon cal-icon-brand" />
      <span className="cal-inside-text">
        <span className="cal-inside-title">{title}</span>
        <span className="cal-inside-detail num">{detail}</span>
      </span>
      <CalIcon name="chevronRight" className="cal-icon cal-icon-faint" />
    </Link>
  );
}

/** One practice on a day: its time, title and place, who it's for, how many are available, the boats and land sessions
 * planned inside it, and Take register once it has started. */
export function PracticeCard({ data, practice, today }: { data: MonthData; practice: Practice; today: Date }) {
  const counts = countsFor(data, practice);
  const canRegister = !practice.cancelled && dayText(practice.startsAt) <= dayText(today);
  const heading = [practice.title ?? "Practice", practice.place].filter(Boolean).join(" · ");
  const sub = [summary(practice), squadText(data, practice), repeatCaption(practice)].filter(Boolean).join(" · ");
  const boats = waterIn(data, practice);
  const land = workoutsIn(data, practice);
  return (
    <div className="cal-card">
      <Link className="cal-card-main" to={links.editPractice(practice.id, practice.startsAt)}>
        <span className="cal-time num">
          <span className="cal-time-start">{time(practice.startsAt)}</span>
          <span className="cal-time-end">{time(practice.endsAt)}</span>
        </span>
        <span className="cal-card-text">
          <span className={practice.cancelled ? "cal-card-title cal-struck" : "cal-card-title"}>
            {kindHasPlan(practice.kind) && <CalIcon name="dumbbell" className="cal-icon cal-icon-secondary" />}
            {heading}
          </span>
          <span className="cal-card-sub num">{sub}</span>
        </span>
        <CalIcon name="chevronRight" className="cal-icon cal-icon-faint" />
      </Link>
      <div className="cal-pills">
        {practice.cancelled ? (
          <span className="cal-pill">Cancelled</span>
        ) : (
          <>
            <span className="cal-pill num">{counts.available} available</span>
            <span className="cal-pill num">{counts.cant} can’t</span>
            <span className="cal-pill num">{counts.noAnswer} no answer</span>
          </>
        )}
      </div>
      {boats.map((s) => (
        <InsideLink key={s.id} to={links.waterSession(s.id)} icon="boat" title="Boats" detail={boatsLine(data, s)} />
      ))}
      {land.map((w) => {
        const start = workoutStart(w);
        return (
          <InsideLink
            key={w.id} to={links.workout(w.id)} icon="stopwatch" title={`Land session · ${w.title}`}
            detail={[start ? time(start) : null, w.zone ?? "Erg workout"].filter(Boolean).join(" · ")}
          />
        );
      })}
      {canRegister && (
        <Link className="cal-inside cal-register" to={links.register(practice.id)}>
          <CalIcon name="check" className="cal-icon cal-icon-brand" />
          <span className="cal-inside-text"><span className="cal-inside-title">Take register</span></span>
          <CalIcon name="chevronRight" className="cal-icon cal-icon-faint" />
        </Link>
      )}
    </div>
  );
}
