import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AddMenu } from "../../calendar/AddMenu";
import { CalIcon } from "../../calendar/CalIcons";
import { links } from "../../calendar/calendarLinks";
import { addDays, dayLabel, weekStart } from "../../rules/calendarRules";
import { firstName, initials } from "../../rules/names";
import { GROUP_NAMES } from "../../rules/rowerGroup";
import { lineContext } from "../needsContext";
import { useNeedsYou } from "../NeedsYouContext";
import { FixButton, TotalCard } from "../NeedsYouPage";
import { FILTERS, linesFor, nextWeekDays, squadSize, totals, type FilterId, type NeedLine } from "../needsYouRules";
import { remindAllLink } from "../remind";

/** What the ✓ does, said in full: it only hides the line. */
const HIDE_TIP = "Hides this line on this browser until tomorrow; it doesn't fix it";

function LineRowV2({ line, today, expanded, onToggle, onClear }: { line: NeedLine; today: Date; expanded: boolean; onToggle: () => void; onClear: () => void }) {
  const { when, since } = lineContext(line, today);
  const hideNote = useId();
  const context = [when, since].filter((part): part is string => part !== null).join(" · ");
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
          {context !== "" && <span className="ny-line-context num">{context}</span>}
        </button>
        <FixButton line={line} />
        <button type="button" className="ny-tick ny-tick-hide" title={HIDE_TIP} aria-describedby={hideNote} onClick={onClear}>Hide until tomorrow</button>
        <span id={hideNote} className="coach-visually-hidden">{HIDE_TIP}</span>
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

/** Needs you in the new version: today's content in the wide layout, each line saying when its session is and since when
 * it has been open, and a ✓ that says what it does. Filters and assignees come later. */
export function NeedsYouPageV2() {
  const needs = useNeedsYou();
  const { data, error, today, open, done, refresh, progress } = needs;
  const [filter, setFilter] = useState<FilterId>("all");
  const [expanded, setExpanded] = useState<string | null>(null);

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
              <TotalCard key={t.filter} total={{ ...t, value: t.value === "–" ? "—" : t.value }} picked={filter === t.filter} onPick={() => setFilter(filter === t.filter ? "all" : t.filter)} />
            ))}
          </div>
          <div className="ny-body">
            <div className="ny-list">
              <div className="ny-chips" role="group" aria-label="Show">
                {FILTERS.filter((f) => f.live).map((f) => (
                  <button key={f.id} type="button" className={filter === f.id ? "ny-chip ny-chip-on" : "ny-chip"} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
                    {f.label} · <span className="num">{f.id === "notImproving" && progress.status === "loading" ? "…" : f.id === "notImproving" && progress.status === "failed" ? "—" : linesFor(open, f.id).length}</span>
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
                      <LineRowV2
                        key={line.key} line={line} today={today} expanded={expanded === line.key}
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
