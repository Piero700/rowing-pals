import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AddMenu } from "../calendar/AddMenu";
import { CalIcon } from "../calendar/CalIcons";
import { links } from "../calendar/calendarLinks";
import { addDays, dayLabel, weekStart } from "../rules/calendarRules";
import { GROUP_NAMES } from "../rules/rowerGroup";
import { useNeedsYou } from "./NeedsYouContext";
import {
  FILTERS, FIX_LABELS, linesFor, nextWeekDays, squadSize, totals, type FilterId, type NeedLine, type NeedTotal,
} from "./needsYouRules";
import { firstName, remindAllLink, remindLink } from "./remind";

const initials = (name: string) => name.split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join("").toUpperCase();

/** The line's fix: Remind opens WhatsApp with the message written; Open rower opens the rower. Crew boat opens the boat or its
 * session; See pieces opens Compare with that rower ticked and Pieces in view; Add a test score opens the test score form. */
function FixButton({ line }: { line: NeedLine }) {
  if (line.fix === "remind") {
    return (
      <a className="ny-fix" href={remindLink(firstName(line.name))} target="_blank" rel="noopener noreferrer">
        {FIX_LABELS.remind}
      </a>
    );
  }
  if (line.fix === "openRower" && line.rowerId) return <Link className="ny-fix" to={links.rower(line.rowerId)}>{FIX_LABELS.openRower}</Link>;
  if (line.fix === "seePieces" && line.rowerId) return <Link className="ny-fix" to={links.comparePieces(line.rowerId)}>{FIX_LABELS.seePieces}</Link>;
  if (line.fix === "addTestScore" && line.rowerId) return <Link className="ny-fix" to={links.newTestScore(line.rowerId)}>{FIX_LABELS.addTestScore}</Link>;
  if (line.fix === "crewBoat" && line.sessionId) {
    // A boat with an empty seat opens its crewing; a boat only unsent, or no boats yet, opens the session (Send, Add boat).
    const to = line.boatId && (line.emptySeats ?? 0) > 0
      ? links.sessionBoat(line.sessionId, line.boatId) : links.waterSession(line.sessionId);
    return <Link className="ny-fix" to={to}>{FIX_LABELS.crewBoat}</Link>;
  }
  return null;
}

function LineRow({ line, expanded, onToggle, onClear }: { line: NeedLine; expanded: boolean; onToggle: () => void; onClear: () => void }) {
  return (
    <li className="ny-line">
      <div className="ny-line-main">
        <span className={`ny-avatar ny-avatar-${line.group ?? "boat"}`} aria-hidden="true">{initials(line.name)}</span>
        <button type="button" className="ny-line-text" aria-expanded={expanded} onClick={onToggle}>
          <span className="ny-line-name">
            <strong>{line.name}</strong>
            {line.group && <span className={`ny-group ny-group-${line.group}`}>{GROUP_NAMES[line.group]}</span>}
          </span>
          <span className="ny-line-why">{line.text}</span>
        </button>
        <FixButton line={line} />
        <button type="button" className="ny-tick" aria-label={`Mark done: ${line.name}, ${line.text}`} onClick={onClear}>✓</button>
      </div>
      {expanded && line.facts.length > 0 && (
        <dl className="ny-facts">
          {line.facts.map((f) => (
            <div key={f.label} className="ny-fact">
              <dt>{f.label}</dt>
              <dd className={f.tone === "warn" ? "num ny-warn" : "num"}>{f.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </li>
  );
}

function TotalCard({ total, picked, onPick }: { total: NeedTotal; picked: boolean; onPick: () => void }) {
  return (
    <button type="button" className={picked ? "ny-total ny-total-picked" : "ny-total"} aria-pressed={picked} onClick={onPick}>
      <span className="ny-total-label">{total.label}</span>
      <span className={`ny-total-value num ny-tone-${total.tone}`}>{total.value}</span>
      <span className="ny-total-sub num">{total.sub}</span>
    </button>
  );
}

/** Needs you, the home (spec §2.2; the V1 board): one list of what needs the coach, each line with its fix and a ✓. The
 * week's lines, boat lines and progress lines are one list. Progress waits for predictions; its note says so, or why it is missing. */
export function NeedsYouPage() {
  const needs = useNeedsYou();
  const { data, error, today, open, done, refresh, progress } = needs;
  const [filter, setFilter] = useState<FilterId>("all");
  const [expanded, setExpanded] = useState<string | null>(null);

  // Coming back to the home after another page shows the latest answers; the shell's own first load serves a first visit.
  const hadData = useRef(data !== null);
  useEffect(() => {
    if (hadData.current) refresh();
  }, [refresh]);

  const shown = open ? linesFor(open, filter) : [];
  const squad = data ? squadSize(data) : 0;
  const days = data ? nextWeekDays(data, today) : [];
  const monday = data ? addDays(weekStart(today, data.weekStartsOn), 7) : null;
  const names = filter === "notAnswered" ? shown.map((l) => firstName(l.name)) : [];

  return (
    <section className="coach-page ny-page">
      <header className="ny-head">
        <div className="ny-head-text">
          <h1>Needs you</h1>
          <p className="ny-sub num">
            {dayLabel(today)}{monday ? ` · planning ${dayLabel(monday)} – ${dayLabel(addDays(monday, 6))}` : ""}
          </p>
        </div>
        <Link className="cal-head-button" to={links.shareWeek}>
          <CalIcon name="share" />
          Share week
        </Link>
        <AddMenu day={today} />
      </header>

      {error && (
        <div className="cal-error-row">
          <p className="cal-error" role="alert">{error}</p>
          <button type="button" className="cal-text-button" onClick={() => refresh(true)}>Try again</button>
        </div>
      )}
      {!data && !error && <p className="cal-note" aria-busy="true">Loading…</p>}

      {data && open && (
        <>
          {progress.note && <p className="cal-error" role="alert">{progress.note}</p>}
          {progress.status === "loading" && <p className="cal-note" aria-busy="true">Working out who isn’t getting faster…</p>}
          <div className="ny-totals">
            {totals(data, needs.lines, today, { status: progress.status, tally: progress.tally }).map((t) => (
              <TotalCard key={t.filter} total={t} picked={filter === t.filter} onPick={() => setFilter(filter === t.filter ? "all" : t.filter)} />
            ))}
          </div>
          <div className="ny-body">
            <div className="ny-list">
              <div className="ny-chips" role="group" aria-label="Show">
                {FILTERS.filter((f) => f.live).map((f) => (
                  <button key={f.id} type="button" className={filter === f.id ? "ny-chip ny-chip-on" : "ny-chip"} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
                    {f.label} · <span className="num">{f.id === "notImproving" && progress.status === "loading" ? "…" : f.id === "notImproving" && progress.status === "failed" ? "–" : linesFor(open, f.id).length}</span>
                  </button>
                ))}
              </div>
              {names.length > 0 && (
                <a className="ny-fix ny-remind-all" href={remindAllLink(names)} target="_blank" rel="noopener noreferrer">Remind all</a>
              )}
              <div className="ny-card">
                {shown.length === 0 ? (
                  <p className="ny-empty">Nothing left here. Nice work.</p>
                ) : (
                  <ul className="ny-lines">
                    {shown.map((line) => (
                      <LineRow
                        key={line.key} line={line} expanded={expanded === line.key}
                        onToggle={() => setExpanded(expanded === line.key ? null : line.key)}
                        onClear={() => needs.clear(line)}
                      />
                    ))}
                  </ul>
                )}
              </div>
              {done.length > 0 && (
                <p className="ny-done">
                  <span className="num">Done today: {done.length}</span>
                  <button type="button" className="cal-text-button" onClick={needs.undoLast}>Undo</button>
                </p>
              )}
            </div>
            <aside className="ny-week" aria-label="Next week">
              <div className="ny-week-head">
                <h2 className="ny-label">Next week</h2>
                <span className="ny-week-of num">can come, of {squad}</span>
              </div>
              <div className="ny-card">
                {days.map((d) => (
                  <div key={d.label} className="ny-day">
                    <div className="ny-day-name num">{d.label}</div>
                    {d.practices.length === 0 && <div className="ny-rest">Rest day</div>}
                    {d.practices.map((p) => (
                      <div key={p.id} className="ny-practice">
                        <span className="ny-practice-time num">{p.time}</span>
                        <span className="ny-practice-title">{p.title}</span>
                        <span className="ny-bar" aria-hidden="true">
                          <span className={p.amber ? "ny-bar-fill ny-bar-amber" : "ny-bar-fill"} style={{ width: `${p.audience === 0 ? 0 : Math.round((p.available / p.audience) * 100)}%` }} />
                        </span>
                        <strong className={p.amber ? "num ny-count ny-warn" : "num ny-count"} aria-label={`${p.available} of ${p.audience} can come${p.amber ? ", fewer than half" : ""}`}>{p.available}</strong>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </aside>
          </div>
        </>
      )}
    </section>
  );
}
