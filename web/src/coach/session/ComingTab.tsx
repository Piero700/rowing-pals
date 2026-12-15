// Who's coming (decision 130): everyone invited, by category, with what they said. Until the session starts a coach can
// answer for a rower and remind the ones who haven't said. Beside it, the counts and the boats so far.
import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { getSupabase } from "../../lib/supabase";
import { boatsOfSessions, type SessionBoat } from "../boats/boatService";
import { PUBLISH_LABELS, publishState } from "../boats/waterSessionModel";
import { links } from "../calendar/calendarLinks";
import { weekName } from "../needs/needsYouRules";
import { remindAllLink, remindLink } from "../needs/remind";
import { time, weekdayName, weekStart } from "../rules/calendarRules";
import type { PracticeAnswer } from "../rules/calendarTypes";
import { boatTitle } from "../rules/boatRules";
import { label } from "../rules/boatType";
import { firstName } from "../rules/names";
import { GROUP_NAMES, ROWER_GROUPS } from "../rules/rowerGroup";
import { announce } from "../shared/announce";
import { useDialog } from "../shared/useDialog";
import { answerCounts, answerRows, type AnswerRow, type SessionData } from "./sessionModel";
import { answerFor, logReminder } from "./sessionService";

const MARK: Record<AnswerRow["mark"], { symbol: string; text: string }> = {
  going: { symbol: "✓", text: "Available" }, cant: { symbol: "✕", text: "Can’t" }, none: { symbol: "?", text: "No answer" },
};
const CHOICES: AnswerRow["mark"][] = ["going", "cant", "none"];
/** As long as the database keeps. */
const MAX_REASON = 200;

const message = (e: unknown) => (e instanceof Error ? e.message : "");

/** Answering for a rower: Available, Can't with a reason, or no answer. */
function ChangeAnswer({ row, onSave, onClose }: { row: AnswerRow; onSave: (mark: AnswerRow["mark"], reason: string) => Promise<string | null>; onClose: () => void }) {
  const heading = useId();
  const root = useRef<HTMLFormElement>(null);
  const [mark, setMark] = useState(row.mark);
  const [reason, setReason] = useState(row.reason ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useDialog(root, onClose, { busy });
  return (
    <div className="pe-scrim">
      <form ref={root} className="pe-dialog ss-change" role="dialog" aria-modal="true" aria-labelledby={heading}
        onSubmit={(e) => {
          e.preventDefault();
          setBusy(true);
          setError(null);
          void onSave(mark, reason).then((failure) => {
            if (failure === null) return;
            setError(failure);
            setBusy(false);
          });
        }}>
        <h2 id={heading}>Answer for {row.name}</h2>
        <div className="pe-segments" role="radiogroup" aria-label="Their answer">
          {CHOICES.map((c) => (
            <button key={c} type="button" role="radio" aria-checked={mark === c} className="pe-segment"
              onClick={() => {
                if (c === mark) return;
                // A note given with Available isn't a reason for Can't.
                setReason(c === row.mark ? row.reason ?? "" : "");
                setMark(c);
              }}>{MARK[c].text}</button>
          ))}
        </div>
        {mark === "cant" && (
          <input className="grouped-field" aria-label="Reason" placeholder="Reason (if they gave one)" maxLength={MAX_REASON} value={reason} onChange={(e) => setReason(e.target.value)} />
        )}
        <p>They see this answer in their app and can change it.</p>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="pe-dialog-buttons">
          <button type="submit" className="pe-dialog-button" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
          <button type="button" className="pe-dialog-button" disabled={busy} onClick={onClose}>Cancel</button>
        </div>
      </form>
    </div>
  );
}

function Boats({ practiceId, sessionIds, client }: { practiceId: string; sessionIds: string[]; client?: SupabaseClient }) {
  const key = sessionIds.join(",");
  const [boats, setBoats] = useState<SessionBoat[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let current = true;
    setError(null);
    boatsOfSessions(client ?? getSupabase(), key === "" ? [] : key.split(",")).then(
      (b) => current && setBoats(b), (e) => current && setError(`Couldn’t load the boats. ${message(e)}`.trim()),
    );
    return () => {
      current = false;
    };
  }, [client, key]);
  return (
    <section className="ss-boats">
      <h2 className="pe-heading">Boats so far</h2>
      {error && <p className="cal-error" role="alert">{error}</p>}
      {boats?.length === 0 && <p className="sp-none">No boats yet.</p>}
      {boats && boats.length > 0 && (
        <ul className="sp-rows">
          {boats.map((b) => (
            <li key={b.id} className="sp-row">
              <Link className="sp-name ss-link" to={links.boatInSession(practiceId, b.sessionId, b.id)}>{boatTitle(b.name, b.boatType)}</Link>
              <span className="ss-quiet num">{label(b.boatType)} · {b.seats.length} in</span>
              <span className="ss-quiet">{PUBLISH_LABELS[publishState(b)]}</span>
            </li>
          ))}
        </ul>
      )}
      <Link className="cal-text-button" to={links.session(practiceId, "boats")}>Crew boats</Link>
    </section>
  );
}

export function ComingTab({ data, now, myId, people, hasBoats, client, onChanged }: {
  data: SessionData; now: Date; myId: string;
  /** Coaches' names, for "set by". */
  people: ReadonlyMap<string, string>;
  hasBoats: boolean; client?: SupabaseClient;
  /** Answers or reminders changed: the page reads them again. */
  onChanged: (change: (d: SessionData) => SessionData) => void;
}) {
  const [changing, setChanging] = useState<AnswerRow | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { practice } = data;
  const rows = answerRows(data);
  const counts = answerCounts(rows);
  const open = !practice.cancelled && now < practice.startsAt;
  const groups = ROWER_GROUPS.filter((g) => rows[g].length > 0);
  const week = weekName(weekStart(practice.startsAt, data.weekStartsOn), now, data.weekStartsOn);
  // Nobody sends themself a reminder, and someone with no member record has no name to greet.
  const askable = (r: AnswerRow) => r.mark === "none" && r.known && r.id !== myId;
  const toRemind = ROWER_GROUPS.flatMap((g) => rows[g]).filter(askable);

  function remind(ids: string[]) {
    setError(null);
    logReminder(client ?? getSupabase(), practice.id, ids).then(
      () => onChanged((d) => ({ ...d, reminders: new Map([...d.reminders, ...ids.map((id) => [id, new Date()] as const)]) })),
      (e) => setError(`WhatsApp opened, but when they were reminded couldn’t be noted. ${message(e)}`.trim()),
    );
  }

  async function save(row: AnswerRow, mark: AnswerRow["mark"], reason: string): Promise<string | null> {
    const answer: PracticeAnswer | null = mark === "none" ? null : mark;
    // Nothing changed: it stays the rower's own answer.
    if (mark === row.mark && (mark !== "cant" || reason.trim() === (row.reason ?? ""))) {
      setChanging(null);
      return null;
    }
    try {
      await answerFor(client ?? getSupabase(), practice.id, row.id, answer, reason);
    } catch (e) {
      return `Couldn’t save the answer. ${message(e)}`.trim();
    }
    const old = data.responses.find((r) => r.userId === row.id);
    onChanged((d) => ({
      ...d, responses: [...d.responses.filter((r) => r.userId !== row.id), {
        practiceId: practice.id, userId: row.id, answer, reason: answer === "cant" && reason.trim() !== "" ? reason.trim() : null,
        checkedInAt: old?.checkedInAt ?? null, answeredBy: answer !== null && row.id !== myId ? myId : null,
      }],
    }));
    announce(`${row.name}: ${MARK[mark].text}.`);
    setChanging(null);
    return null;
  }

  return (
    <div className="ss-coming">
      <div className="ss-main">
        {error && <p className="cal-error" role="alert">{error}</p>}
        {open && toRemind.length > 0 && (
          <p className="sp-unanswered">
            <span className="num">{counts.none} not answered</span>
            <a className="cal-text-button num" href={remindAllLink(toRemind.map((r) => firstName(r.name)), week)} target="_blank" rel="noopener noreferrer"
              onClick={() => remind(toRemind.map((r) => r.id))}>Remind the {toRemind.length}</a>
          </p>
        )}
        {data.audience.size === 0 && <p className="sp-none">Nobody is invited to this session.</p>}
        <div className="ss-groups">
          {groups.map((g) => (
            <section key={g} className="ss-group">
              <h2 className="sp-group-name num">{GROUP_NAMES[g]} · {rows[g].filter((r) => r.mark === "going").length} of {rows[g].length}</h2>
              <ul className="sp-rows">
                {rows[g].map((r) => (
                  <li key={r.id} className={`ss-row sp-mark-${r.mark}`}>
                    <span className="sp-mark" aria-hidden="true">{MARK[r.mark].symbol}</span>
                    <span className="coach-visually-hidden">{MARK[r.mark].text}</span>
                    <span className="ss-who">
                      <span className="ss-name">
                        {r.known ? <Link className="ss-link" to={links.rower(r.id)}>{r.name}</Link> : r.name}
                        {r.cox && <span className="sp-cox">COX</span>}
                      </span>
                      {r.reason && <span className="ss-quiet">{r.reason}</span>}
                      {r.answeredBy && <span className="ss-quiet">set by {r.answeredBy === myId ? "you" : people.get(r.answeredBy) ?? "a coach"}</span>}
                      {r.remindedAt && <span className="ss-quiet num">reminded {weekdayName(r.remindedAt)} {time(r.remindedAt)}</span>}
                    </span>
                    {open && askable(r) && (
                      <a className="cal-text-button" href={remindLink(firstName(r.name), week)} target="_blank" rel="noopener noreferrer"
                        aria-label={`Remind ${r.name}`} onClick={() => remind([r.id])}>Remind</a>
                    )}
                    {open && r.known && <button type="button" className="cal-text-button" aria-label={`Change ${r.name}’s answer`} onClick={() => setChanging(r)}>Change</button>}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        {!open && !practice.cancelled && data.audience.size > 0 && <p className="sp-none">It has started, so answers can’t be changed. Take the register instead.</p>}
      </div>
      <aside className="ss-side" aria-label="At a glance">
        <dl className="ss-counts">
          {([["Available", counts.going], ["Can’t", counts.cant], ["No answer", counts.none], ["Coxes available", counts.coxes]] as const).map(([name, n]) => (
            <div key={name} className="ss-count"><dt>{name}</dt><dd className="num">{n}</dd></div>
          ))}
        </dl>
        {hasBoats && <Boats practiceId={practice.id} sessionIds={data.waters.map((w) => w.id)} client={client} />}
      </aside>
      {changing && <ChangeAnswer row={changing} onSave={(mark, reason) => save(changing, mark, reason)} onClose={() => setChanging(null)} />}
    </div>
  );
}
