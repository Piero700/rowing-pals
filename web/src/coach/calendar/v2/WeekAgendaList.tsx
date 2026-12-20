import { dayLabel, dayText, time } from "../../rules/calendarRules";
import type { RowerGroup } from "../../rules/rowerGroup";
import { AddMenu } from "../AddMenu";
import { CalIcon } from "../CalIcons";
import { NO_DRAG, dragClass, dropClass, type WeekDrag } from "../plan/weekDrag";
import { LOOK } from "./sessionLook";
import type { AgendaDay, AgendaSession } from "./weekAgenda";

/** The four groups' pills; Not set shows only when someone is in it (decision 123). */
const PILLS: { group: RowerGroup; label: string }[] = [
  { group: "seniorMen", label: "SM" }, { group: "seniorWomen", label: "SW" },
  { group: "noviceMen", label: "NM" }, { group: "noviceWomen", label: "NW" },
];

/** "SM 4 · SW 3" as pills, for those going; a group nobody in is going from is left out. */
function Pills({ groups }: { groups: AgendaSession["groups"] }) {
  const shown = PILLS.filter((p) => groups[p.group] > 0);
  if (shown.length === 0 && groups.notSet === 0) return null;
  return (
    <span className="wa-pills">
      {shown.map((p) => <span key={p.group} className="wa-pill"><span>{p.label}</span> <span className="num">{groups[p.group]}</span></span>)}
      {groups.notSet > 0 && <span className="wa-pill"><span>Not set</span> <span className="num">{groups.notSet}</span></span>}
    </span>
  );
}

function Row({ session, selected, drag, onPick }: { session: AgendaSession; selected: boolean; drag: WeekDrag; onPick: (id: string) => void }) {
  const cls = ["wa-session", selected ? "wa-session-selected" : "", session.cancelled ? "wa-session-cancelled" : "", dragClass(drag, session.id)].filter(Boolean).join(" ");
  return (
    <button type="button" data-session={session.id} className={cls} aria-pressed={selected} onClick={() => onPick(session.id)}>
      <span className="wa-time num">{session.start ? time(session.start) : ""}</span>
      <CalIcon name={LOOK[session.look].icon} className="wa-kind-icon" />
      <span className="wa-kind-name">{LOOK[session.look].name}</span>
      <span className="wa-title">
        {session.title}
        {session.cancelled && <span className="wa-cancelled"> · Cancelled</span>}
      </span>
      {!session.cancelled && session.asksAvailability && (
        <span className="wa-counts num" aria-label={`${session.coming} coming, ${session.cant} can’t, ${session.noAnswer} no answer`}>
          <span className="wa-coming">✓{session.coming}</span> <span className="wa-cant">✕{session.cant}</span> <span>?{session.noAnswer}</span>
        </span>
      )}
      {!session.cancelled && <Pills groups={session.groups} />}
      {session.state && <span className={`wa-state wb-state-${session.state.tone} num`}>{session.state.text}</span>}
      {!session.cancelled && session.warning && <span className="wa-state wb-state-todo num">{session.warning}</span>}
      {session.boats.length > 0 && <span className="wa-boats">{session.boats.join(", ")}</span>}
    </button>
  );
}

/** Seven day rows from the club's week start: each session one row, today marked with a + on each, an empty day
 * reading "Nothing on". */
export function WeekAgenda({ days, selectedId, drag = NO_DRAG, onPick }: { days: AgendaDay[]; selectedId: string | null; drag?: WeekDrag; onPick: (id: string) => void }) {
  return (
    <div className="wa">
      {days.map((d) => (
        <section key={d.day.getTime()} data-drop-day={dayText(d.day)} className={["wa-day", d.isToday ? "wa-day-today" : "", dropClass(drag, d.day)].filter(Boolean).join(" ")} aria-label={dayLabel(d.day)}>
          <div className="wa-day-head">
            <h3 className="wa-day-label">
              <span className="num">{dayLabel(d.day)}</span>
              {d.isToday && <span className="wa-today"> · Today</span>}
            </h3>
            <AddMenu day={d.day} compact />
          </div>
          <div className="wa-sessions">
            {d.sessions.length === 0 && <p className="wa-empty">Nothing on</p>}
            {d.sessions.map((s) => <Row key={s.id} session={s} selected={s.id === selectedId} drag={drag} onPick={onPick} />)}
          </div>
        </section>
      ))}
    </div>
  );
}
