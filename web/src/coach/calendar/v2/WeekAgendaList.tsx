import { dayLabel, time } from "../../rules/calendarRules";
import type { RowerGroup } from "../../rules/rowerGroup";
import { CalIcon, type CalIconName } from "../CalIcons";
import type { AgendaDay, AgendaSession } from "./weekAgenda";

const LOOK: Record<AgendaSession["look"], { icon: CalIconName; name: string }> = {
  session: { icon: "stopwatch", name: "Session" }, erg: { icon: "stopwatch", name: "Erg session" }, gym: { icon: "dumbbell", name: "Gym session" },
  outing: { icon: "water", name: "Outing" }, race: { icon: "flag", name: "Race" }, event: { icon: "calendar", name: "Event" },
};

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

function Row({ session, selected, onPick }: { session: AgendaSession; selected: boolean; onPick: (id: string) => void }) {
  const cls = ["wa-session", selected ? "wa-session-selected" : "", session.cancelled ? "wa-session-cancelled" : ""].filter(Boolean).join(" ");
  return (
    <button type="button" className={cls} aria-pressed={selected} onClick={() => onPick(session.id)}>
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
      {session.boats.length > 0 && <span className="wa-boats">{session.boats.join(", ")}</span>}
    </button>
  );
}

/** Seven day rows from the club's week start: each session one row, today marked, an empty day reading "Nothing on". */
export function WeekAgenda({ days, selectedId, onPick }: { days: AgendaDay[]; selectedId: string | null; onPick: (id: string) => void }) {
  return (
    <div className="wa">
      {days.map((d) => (
        <section key={d.day.getTime()} className={d.isToday ? "wa-day wa-day-today" : "wa-day"} aria-label={dayLabel(d.day)}>
          <h3 className="wa-day-label">
            <span className="num">{dayLabel(d.day)}</span>
            {d.isToday && <span className="wa-today"> · Today</span>}
          </h3>
          <div className="wa-sessions">
            {d.sessions.length === 0 && <p className="wa-empty">Nothing on</p>}
            {d.sessions.map((s) => <Row key={s.id} session={s} selected={s.id === selectedId} onPick={onPick} />)}
          </div>
        </section>
      ))}
    </div>
  );
}
