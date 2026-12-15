import { isAmber } from "../../needs/needsYouRules";
import { dayLabel, time } from "../../rules/calendarRules";
import { AddMenu } from "../AddMenu";
import { CalIcon } from "../CalIcons";
import { LOOK } from "./sessionLook";
import type { AgendaDay, AgendaSession } from "./weekAgenda";

/** From this column on, a day's Add menu opens leftwards so it stays in the window. */
const MENU_FLIPS_AT = 4;

/** How many can come, as a bar of everyone asked (amber under half) and the three counts. */
function WhoCanCome({ session: s }: { session: AgendaSession }) {
  const amber = isAmber(s.coming, s.audience);
  return (
    <>
      <span className="wb-bar" aria-hidden="true">
        <span className={amber ? "wb-bar-fill wb-bar-amber" : "wb-bar-fill"} style={{ width: `${s.audience === 0 ? 0 : Math.round((s.coming / s.audience) * 100)}%` }} />
      </span>
      <span className="wb-counts num" role="img" aria-label={`${s.coming} can come, ${s.cant} can’t, ${s.noAnswer} no answer${amber ? ". Fewer than half can come" : ""}`}>
        <span className={amber ? "wb-coming wb-amber" : "wb-coming"}>✓ {s.coming}</span>
        <span>✕ {s.cant}</span>
        <span>? {s.noAnswer}</span>
      </span>
    </>
  );
}

function Card({ session: s, onPick }: { session: AgendaSession; onPick: (id: string) => void }) {
  return (
    <button type="button" data-session={s.id} className={s.cancelled ? "wb-card wb-card-cancelled" : "wb-card"} onClick={() => onPick(s.id)}>
      <span className="wb-card-top">
        <CalIcon name={LOOK[s.look].icon} className="wb-icon" />
        {s.start && <span className="wb-time num">{time(s.start)}</span>}
        <span className="wb-kind">{LOOK[s.look].name}</span>
      </span>
      <span className="wb-title">{s.title}</span>
      {s.squads && <span className="wb-squads">{s.squads}</span>}
      {!s.cancelled && s.asksAvailability && <WhoCanCome session={s} />}
      {s.cancelled && <span className="wb-state">Cancelled</span>}
      {s.state && <span className={`wb-state wb-state-${s.state.tone} num`}>{s.state.text}</span>}
    </button>
  );
}

/** The week as seven columns (decision 130): a card per session, and a + on each day that adds to that day. */
export function WeekBoard({ days, onPick }: { days: AgendaDay[]; onPick: (id: string) => void }) {
  return (
    <div className="wb">
      {days.map((d, i) => (
        <section key={d.day.getTime()} className={d.isToday ? "wb-day wb-day-today" : "wb-day"} aria-label={`${dayLabel(d.day)}${d.isToday ? ", today" : ""}`}>
          <div className="wb-day-head">
            <h2 className="wb-day-name num" aria-hidden="true">{dayLabel(d.day)}</h2>
            <AddMenu day={d.day} compact opens={i < MENU_FLIPS_AT ? "right" : "left"} />
          </div>
          {d.sessions.length === 0 && <p className="wb-empty">Nothing on</p>}
          {d.sessions.map((s) => <Card key={s.id} session={s} onPick={onPick} />)}
        </section>
      ))}
    </div>
  );
}
