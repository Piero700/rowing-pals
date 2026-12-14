import { Link } from "react-router-dom";
import { dayLabel, dayText, time } from "../../rules/calendarRules";
import type { ClubMember, PracticeResponse } from "../../rules/calendarTypes";
import { summary } from "../../rules/planRules";
import { ROWER_GROUPS, GROUP_NAMES } from "../../rules/rowerGroup";
import { workoutStart } from "../../rules/practiceFold";
import { remindAllLink } from "../../needs/remind";
import { links } from "../calendarLinks";
import { boatsLine, squadText, waterIn } from "../calendarModel";
import type { MonthData } from "../calendarTypes";
import { whosComing, type ComingRow } from "./whosComing";

const MARK: Record<ComingRow["mark"], { symbol: string; text: string }> = {
  going: { symbol: "✓", text: "Available" },
  cant: { symbol: "✕", text: "Can’t" },
  none: { symbol: "?", text: "No answer" },
};

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? "";

function Columns({ rows }: { rows: ReturnType<typeof whosComing> }) {
  const groups = ROWER_GROUPS.filter((g) => g !== "notSet" || rows.notSet.length > 0);
  const unanswered = ROWER_GROUPS.flatMap((g) => rows[g]).filter((r) => r.mark === "none");
  const firsts = unanswered.map((r) => firstName(r.name));
  return (
    <>
      {unanswered.length > 0 && (
        <p className="sp-unanswered">
          <span className="num">{`${unanswered.length} not answered`}</span>{" "}
          <a className="cal-text-button" href={remindAllLink(firsts)} target="_blank" rel="noopener noreferrer">
            <span className="num">{`Remind the ${unanswered.length}`}</span>
          </a>
        </p>
      )}
      <div className="sp-groups">
        {groups.map((g) => (
          <section key={g} className="sp-group">
            <h3 className="sp-group-name">{GROUP_NAMES[g]}</h3>
            {rows[g].length === 0 && <p className="sp-none">Nobody</p>}
            <ul className="sp-rows">
              {rows[g].map((r) => (
                <li key={r.id} className={`sp-row sp-mark-${r.mark}`}>
                  <span className="sp-mark" aria-hidden="true">{MARK[r.mark].symbol}</span>
                  <span className="coach-visually-hidden">{MARK[r.mark].text}</span>
                  <span className="sp-name">{r.name}</span>
                  {r.cox && <span className="sp-cox">COX</span>}
                  {r.reason && <span className="sp-reason">{r.reason}</span>}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}

/** The session picked on the new Calendar, beside the week: its time and plan, Edit, the register, and who is coming by
 * group (decision 125). Land and water sessions, and events that don't ask, show no groups. */
export function SessionPanel({ id, data, members, today }: { id: string; data: MonthData; members: ClubMember[]; today: Date }) {
  const p = data.practices.find((x) => x.id === id);
  if (p) {
    const audience = data.practiceAudiences[p.id] ?? new Set<string>();
    const rows = whosComing(audience, data.responses[p.id] ?? [], members);
    const canRegister = !p.cancelled && dayText(p.startsAt) <= dayText(today);
    const plan = summary(p);
    const boats = waterIn(data, p);
    return (
      <div className="session-panel">
        <h2 className="sp-title">{p.title ?? "Practice"}</h2>
        <p className="sp-time num">
          {dayLabel(p.startsAt)} · {time(p.startsAt)}–{time(p.endsAt)}
          {p.place ? ` · ${p.place}` : ""}
        </p>
        <p className="sp-sub">{squadText(data, p)}{p.cancelled ? " · Cancelled" : ""}</p>
        {plan && <p className="sp-plan num">{plan}</p>}
        <div className="sp-actions">
          <Link className="cal-head-button" to={links.editPractice(p.id, p.startsAt)}>Edit</Link>
          {canRegister && <Link className="cal-head-button" to={links.register(p.id)}>Take the register</Link>}
        </div>
        {!p.cancelled && (audience.size === 0 ? <p className="sp-none">Nobody is invited to this practice</p> : <Columns rows={rows} />)}
        {boats.map((s) => (
          <Link key={s.id} className="sp-boats" to={links.waterSession(s.id)}>
            <span className="sp-boats-title">Boats</span>
            <span className="sp-boats-detail num">{boatsLine(data, s)}</span>
            {(data.waterBoatNames?.[s.id] ?? []).map((n) => <span key={n} className="sp-boat">{n}</span>)}
          </Link>
        ))}
      </div>
    );
  }

  const e = data.events.find((x) => x.id === id);
  if (e) {
    const audience = data.eventAudiences[e.id] ?? new Set<string>();
    const asFor: PracticeResponse[] = (data.eventResponses[e.id] ?? []).map((r) => ({
      practiceId: e.id, userId: r.userId, answer: r.canCome ? "going" : "cant", reason: r.reason, checkedInAt: null,
    }));
    const rows = whosComing(audience, asFor, members);
    return (
      <div className="session-panel">
        <h2 className="sp-title">{e.name}</h2>
        <p className="sp-time num">{e.firstDay === e.lastDay ? e.firstDay : `${e.firstDay} to ${e.lastDay}`}{e.place ? ` · ${e.place}` : ""}</p>
        {e.note && <p className="sp-plan">{e.note}</p>}
        <div className="sp-actions">
          <Link className="cal-head-button" to={links.editEvent(e.id)}>Edit</Link>
        </div>
        {e.asksAvailability && (audience.size === 0 ? <p className="sp-none">Nobody is invited to this event</p> : <Columns rows={rows} />)}
      </div>
    );
  }

  const w = data.workouts.find((x) => x.id === id);
  if (w) {
    const start = workoutStart(w);
    return (
      <div className="session-panel">
        <h2 className="sp-title">{w.title}</h2>
        <p className="sp-time num">{[w.workoutDate, start ? time(start) : null].filter(Boolean).join(" · ")}</p>
        {w.description && <p className="sp-plan">{w.description}</p>}
        <div className="sp-actions">
          <Link className="cal-head-button" to={links.editWorkout(w.id)}>Edit</Link>
        </div>
      </div>
    );
  }

  const ws = data.waterSessions.find((x) => x.id === id);
  if (ws) {
    return (
      <div className="session-panel">
        <h2 className="sp-title">{ws.title}</h2>
        <p className="sp-time num">{dayLabel(ws.startsAt)} · {time(ws.startsAt)}–{time(ws.endsAt)}</p>
        {ws.plan && <p className="sp-plan">{ws.plan}</p>}
        <div className="sp-actions">
          <Link className="cal-head-button" to={links.waterSession(ws.id)}>Edit</Link>
        </div>
        <p className="sp-boats-detail num">{boatsLine(data, ws)}</p>
        <p className="sp-boats">{(data.waterBoatNames?.[ws.id] ?? []).join(", ")}</p>
      </div>
    );
  }
  return null;
}
