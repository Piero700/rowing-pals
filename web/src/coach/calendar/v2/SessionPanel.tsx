import { LOOK } from "./sessionLook";
import { lookOf } from "./weekAgenda";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { getSupabase } from "../../../lib/supabase";
import { boatsOfSessions, type SessionBoat } from "../../boats/boatService";
import { seatName } from "../../rules/boatRules";
import { isCoxed } from "../../rules/boatType";
import { dayLabel, dayText, eventDays, parseDay, time, weekStart } from "../../rules/calendarRules";
import type { ClubMember } from "../../rules/calendarTypes";
import { summary } from "../../rules/planRules";
import { ROWER_GROUPS, GROUP_NAMES } from "../../rules/rowerGroup";
import { workoutStart } from "../../rules/practiceFold";
import { weekName } from "../../needs/needsYouRules";
import { remindAllLink } from "../../needs/remind";
import { logReminder } from "../../session/sessionService";
import { withWeekQuery } from "../../shared/coachFilter";
import { links } from "../calendarLinks";
import { EventAnswers, EventStats } from "../EventAnswers";
import { boatsLine, squadText, waterIn, workoutsIn } from "../calendarModel";
import type { MonthData } from "../calendarTypes";
import { TakeOff } from "../TakeOff";
import { whosComing, type ComingRow } from "./whosComing";

const MARK: Record<ComingRow["mark"], { symbol: string; text: string }> = {
  going: { symbol: "✓", text: "Available" },
  cant: { symbol: "✕", text: "Can’t" },
  none: { symbol: "?", text: "No answer" },
};

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? "";

function Columns({ rows, members, week, onRemind }: { rows: ReturnType<typeof whosComing>; members: ClubMember[]; week: string | null; onRemind: (ids: string[]) => void }) {
  const groups = ROWER_GROUPS.filter((g) => g !== "notSet" || rows.notSet.length > 0);
  const unanswered = ROWER_GROUPS.flatMap((g) => rows[g]).filter((r) => r.mark === "none");
  // Someone with no member record has no name to greet; they still count.
  const known = new Set(members.map((x) => x.id));
  const asked = unanswered.filter((r) => known.has(r.id));
  const firsts = asked.map((r) => firstName(r.name));
  return (
    <>
      {unanswered.length > 0 && (
        <p className="sp-unanswered">
          <span className="num">{`${unanswered.length} not answered`}</span>{" "}
          {week !== null && <a className="cal-text-button" href={remindAllLink(firsts, week)} target="_blank" rel="noopener noreferrer" onClick={() => onRemind(asked.map((r) => r.id))}>
            <span className="num">{`Remind the ${unanswered.length}`}</span>
          </a>}
        </p>
      )}
      <div className="sp-groups">
        {groups.map((g) => (
          <section key={g} className="sp-group">
            <h3 className="sp-group-name">{GROUP_NAMES[g]}</h3>
            {rows[g].length === 0 && <p className="sp-none">Nobody.</p>}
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

/** The detail's properties: 28 px label-and-value rows (dense layout). A row with no value is left out. */
function Props({ rows }: { rows: [string, string | null | undefined][] }) {
  const shown = rows.filter((r): r is [string, string] => !!r[1]);
  if (shown.length === 0) return null;
  return (
    <dl className="sp-props">
      {shown.map(([label, value]) => (
        <div key={label} className="sp-prop">
          <dt className="sp-prop-label">{label}</dt>
          <dd className="sp-prop-value num">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The crews of these water sessions' boats, loaded when shown: each boat's name and its crew in seat order. */
function Crews({ sessionIds, members, client }: { sessionIds: string[]; members: ClubMember[]; client?: SupabaseClient }) {
  const key = sessionIds.join(",");
  const [boats, setBoats] = useState<SessionBoat[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let current = true;
    setBoats(null);
    setError(null);
    boatsOfSessions(client ?? getSupabase(), key.split(","))
      .then((b) => { if (current) setBoats(b); })
      .catch((e) => { if (current) setError(`Couldn’t load the boats. ${e instanceof Error ? e.message : ""}`.trim()); });
    return () => { current = false; };
  }, [client, key]);
  if (error) return <p className="cal-error" role="alert">{error}</p>;
  if (!boats) return null;
  const names = new Map(members.map((m) => [m.id, m.displayName]));
  return (
    <>
      {boats.map((b) => {
        // Bow first and the cox last.
        const crew = [...b.seats].sort((x, y) => (x.seat || 99) - (y.seat || 99));
        return (
          <div key={b.id} className="sp-crew">
            <h3 className="sp-group-name">{b.name}</h3>
            {crew.length === 0 && <p className="sp-none">No crew yet.</p>}
            <ul className="sp-rows">
              {crew.map((s) => (
                <li key={s.seat} className="sp-row">
                  <span className="sp-seat">{seatName(s.seat, b.boatType)}</span>
                  <span className="sp-name">{names.get(s.userId) ?? "Unknown rower"}</span>
                  {s.seat === 0 && isCoxed(b.boatType) && seatName(s.seat, b.boatType) !== "Cox" && <span className="sp-cox">COX</span>}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </>
  );
}

/** The session picked on the new Calendar, beside the week: its time and plan, Edit, the register, and who is coming by
 * group (decision 125). A race shows who can race and Crew boats (decision 129). Land and water sessions show no groups. */
export function SessionPanel({ id, data, members, today, client, onMove, onGone }: {
  id: string; data: MonthData; members: ClubMember[]; today: Date; client?: SupabaseClient;
  /** Move to… (decision 133), when this session can move. */
  onMove?: () => void;
  /** It has been cancelled or deleted (decision 136). */
  onGone: () => void;
}) {
  const { search } = useLocation();
  const to = (path: string) => withWeekQuery(path, search);
  const move = onMove && <button type="button" className="cal-head-button" onClick={onMove}>Move to…</button>;
  const p = data.practices.find((x) => x.id === id);
  if (p) {
    const audience = data.practiceAudiences[p.id] ?? new Set<string>();
    const rows = whosComing(audience, data.responses[p.id] ?? [], members);
    const canRegister = !p.cancelled && dayText(p.startsAt) <= dayText(today);
    const plan = summary(p);
    const boats = waterIn(data, p);
    const ergs = workoutsIn(data, p);
    // An erg session that asks is edited as the erg session it is.
    const own = ergs.find((w) => w.practiceId === p.id);
    return (
      <div className="session-panel">
        <h2 tabIndex={-1} className="sp-title">{p.title ?? LOOK[lookOf(p)].name}</h2>
        <p className="sp-time num">{dayLabel(p.startsAt)} · {time(p.startsAt)}–{time(p.endsAt)}</p>
        <Props rows={[["Place", p.place], ["Meet at", boats[0]?.meetAt ?? null], ["Squad", squadText(data, p)], ["Plan", plan ?? boats[0]?.plan ?? null], ["Status", p.cancelled ? "Cancelled" : null]]} />
        <div className="sp-actions">
          <Link className="cal-head-button" to={links.session(p.id)}>Open</Link>
          <Link className="cal-head-button" to={to(own ? links.editErg(own.id, p.startsAt) : links.editPractice(p.id, p.startsAt))}>Edit</Link>
          {move}
          {boats[0] && !p.cancelled && <Link className="cal-head-button" to={links.session(p.id, "boats")}>Crew boats</Link>}
          {canRegister && <Link className="cal-head-button" to={links.register(p.id)}>Take the register</Link>}
        </div>
        {!p.cancelled && (
          <TakeOff key={p.id} client={client} onDone={onGone} target={own
            ? { kind: "erg", id: own.id, title: own.title, asksUntil: p.startsAt }
            : { kind: "practice", id: p.id, startsAt: p.startsAt, seriesId: p.seriesId, rowers: audience.size, hasBoats: boats.length > 0, hasErgs: ergs.length > 0 }} />
        )}
        {!p.cancelled && (audience.size === 0 ? <p className="sp-none">Nobody is invited to this session.</p> : <Columns rows={rows} members={members} onRemind={(ids) => {
          // The note of when they were reminded is extra to the message itself.
          if (ids.length > 0) logReminder(client ?? getSupabase(), p.id, ids).catch((e) => console.warn("The reminder couldn’t be noted:", e instanceof Error ? e.message : e));
        }} week={p.startsAt < today ? null : weekName(weekStart(p.startsAt, data.weekStartsOn), today, data.weekStartsOn)} />)}
        {ergs.map((w) => (
          <Link key={w.id} className="sp-boats" to={w.practiceId === p.id ? links.session(p.id, "results") : links.workout(w.id)}>
            <span className="sp-boats-title">Erg session</span>
            <span className="sp-boats-detail num">{w.title}</span>
          </Link>
        ))}
        {boats.map((s) => (
          <Link key={s.id} className="sp-boats" to={links.session(p.id, "boats")}>
            <span className="sp-boats-title">Boats</span>
            <span className="sp-boats-detail num">{boatsLine(data, s)}</span>
          </Link>
        ))}
        {boats.length > 0 && <Crews sessionIds={boats.map((s) => s.id)} members={members} client={client} />}
      </div>
    );
  }

  const e = data.events.find((x) => x.id === id);
  if (e) {
    const audience = data.eventAudiences[e.id] ?? new Set<string>();
    const responses = data.eventResponses[e.id] ?? [];
    return (
      <div className="session-panel">
        <h2 tabIndex={-1} className="sp-title">{e.name}</h2>
        <p className="sp-time num">{eventDays(e)}</p>
        <Props rows={[["Place", e.place], ["Note", e.note]]} />
        <div className="sp-actions">
          <Link className="cal-head-button" to={to(links.event(e.id))}>Open</Link>
          {e.kind === "race" && <Link className="cal-head-button" to={links.crewBoats(e.id)}>Crew boats</Link>}
          <Link className="cal-head-button" to={to(links.editEvent(e.id, parseDay(e.firstDay) ?? undefined))}>Edit</Link>
        </div>
        <TakeOff key={e.id} client={client} onDone={onGone} target={{ kind: e.kind, id: e.id, title: e.name }} />
        {e.asksAvailability && <EventStats event={e} audience={audience} responses={responses} />}
        <EventAnswers event={e} audience={audience} responses={responses} members={members} />
      </div>
    );
  }

  const w = data.workouts.find((x) => x.id === id);
  if (w) {
    const start = workoutStart(w);
    const day = parseDay(w.workoutDate);
    const workoutDay = day ? dayLabel(day) : w.workoutDate;
    return (
      <div className="session-panel">
        <h2 tabIndex={-1} className="sp-title">{w.title}</h2>
        <p className="sp-time num">{[workoutDay, start ? time(start) : null].filter(Boolean).join(" · ")}</p>
        <Props rows={[["Plan", w.description]]} />
        <div className="sp-actions">
          <Link className="cal-head-button" to={links.ergSession(w.id)}>Open</Link>
          <Link className="cal-head-button" to={to(links.editErg(w.id, day ?? undefined))}>Edit</Link>
          {move}
        </div>
        <TakeOff key={w.id} client={client} onDone={onGone} target={{ kind: "erg", id: w.id, title: w.title, asksUntil: null }} />
      </div>
    );
  }

  const ws = data.waterSessions.find((x) => x.id === id);
  if (ws) {
    return (
      <div className="session-panel">
        <h2 tabIndex={-1} className="sp-title">{ws.title}</h2>
        <p className="sp-time num">{dayLabel(ws.startsAt)} · {time(ws.startsAt)}–{time(ws.endsAt)}</p>
        <Props rows={[["Plan", ws.plan], ["Boats", boatsLine(data, ws)]]} />
        <div className="sp-actions">
          <Link className="cal-head-button" to={links.waterSession(ws.id)}>Edit</Link>
        </div>
        <TakeOff key={ws.id} client={client} onDone={onGone} target={{ kind: "outing", id: ws.id }} />
        <Crews sessionIds={[ws.id]} members={members} client={client} />
      </div>
    );
  }
  return null;
}
