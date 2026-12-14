import { Link } from "react-router-dom";
import { eventDays, time } from "../rules/calendarRules";
import type { CoachWorkout, WaterSession } from "../rules/calendarTypes";
import { workoutStart } from "../rules/practiceFold";
import { AddMenu } from "./AddMenu";
import { CalIcon } from "./CalIcons";
import { links } from "./calendarLinks";
import {
  boatsLine, eventCountsFor, eventsOn, heading, otherWorkoutsOn, practicesOn, waterSessionsOn,
} from "./calendarModel";
import type { CalendarEvent, MonthData } from "./calendarTypes";
import { PracticeCard } from "./PracticeCard";

/** A race or event on the coach's Calendar: its days, place and who can come. */
export function EventCard({ data, event }: { data: MonthData; event: CalendarEvent }) {
  const counts = eventCountsFor(data, event);
  const verb = event.kind === "race" ? "race" : "come";
  return (
    <Link className="cal-card cal-card-link" to={links.event(event.id)}>
      <span className="cal-tile"><CalIcon name={event.kind === "race" ? "flag" : "calendar"} className="cal-icon" /></span>
      <span className="cal-card-text">
        <span className="cal-card-title">{event.name}</span>
        <span className="cal-card-sub num">{[eventDays(event), event.place].filter(Boolean).join(" · ")}</span>
        {event.asksAvailability && (
          <span className="cal-card-sub num">{counts.available} can {verb} · {counts.cant} can’t · {counts.noAnswer} no answer</span>
        )}
      </span>
      <CalIcon name="chevronRight" className="cal-icon cal-icon-faint" />
    </Link>
  );
}

function LandSessionCard({ workout }: { workout: CoachWorkout }) {
  const start = workoutStart(workout);
  return (
    <div className="cal-card cal-card-row">
      <Link className="cal-card-main" to={links.workout(workout.id)}>
        {start && <span className="cal-time num"><span className="cal-time-start">{time(start)}</span></span>}
        <span className="cal-card-text">
          <span className="cal-card-title">Land session · {workout.title}</span>
          <span className="cal-card-sub">{workout.zone ?? "Erg workout"}</span>
        </span>
      </Link>
      <Link className="cal-icon-button" to={links.notepad(workout.id)} aria-label={`Notepad for ${workout.title}`} title={`Notepad for ${workout.title}`}>
        <CalIcon name="pencil" />
      </Link>
    </div>
  );
}

function WaterCard({ data, session }: { data: MonthData; session: WaterSession }) {
  return (
    <Link className="cal-card cal-card-link" to={links.waterSession(session.id)}>
      <span className="cal-time num"><span className="cal-time-start">{time(session.startsAt)}</span></span>
      <span className="cal-card-text">
        <span className="cal-card-title">Water · {session.title}</span>
        <span className="cal-card-sub num">{boatsLine(data, session)}</span>
      </span>
      <CalIcon name="chevronRight" className="cal-icon cal-icon-faint" />
    </Link>
  );
}

function DaySection({ data, day, today }: { data: MonthData | null; day: Date; today: Date }) {
  const practices = data ? practicesOn(data, day) : [];
  const workouts = data ? otherWorkoutsOn(data, day) : [];
  const water = data ? waterSessionsOn(data, day) : [];
  const events = data ? eventsOn(data, day) : [];
  const empty = practices.length + workouts.length + water.length + events.length === 0;
  return (
    <section className="cal-day-section">
      <div className="cal-day-head">
        <h2 className="cal-day-title num">{heading(day, today)}</h2>
        <AddMenu day={day} />
      </div>
      {!data && <p className="cal-note">Loading…</p>}
      {data && empty && <p className="cal-note">Nothing on. Use Add to set a practice, a land or water session, a race or an event.</p>}
      {data && (
        <div className="cal-cards">
          {practices.map((p) => <PracticeCard key={p.id} data={data} practice={p} today={today} />)}
          {workouts.map((w) => <LandSessionCard key={w.id} workout={w} />)}
          {water.map((s) => <WaterCard key={s.id} data={data} session={s} />)}
          {events.map((e) => <EventCard key={e.id} data={data} event={e} />)}
        </div>
      )}
    </section>
  );
}

/** The chosen day's sections, and tomorrow's when the chosen day is today. */
export function DaySections({ data, days, today }: { data: MonthData | null; days: Date[]; today: Date }) {
  return (
    <>
      {days.map((day) => <DaySection key={day.getTime()} data={data} day={day} today={today} />)}
    </>
  );
}
