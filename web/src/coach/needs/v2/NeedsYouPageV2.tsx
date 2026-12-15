import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { getSupabase } from "../../../lib/supabase";
import { AddMenu } from "../../calendar/AddMenu";
import { CalIcon } from "../../calendar/CalIcons";
import { links } from "../../calendar/calendarLinks";
import { addDays, dayLabel, weekStart } from "../../rules/calendarRules";
import { firstName, initials } from "../../rules/names";
import { GROUP_NAMES } from "../../rules/rowerGroup";
import { lineContext } from "../needsContext";
import { useNeedsYou } from "../NeedsYouContext";
import { FixButton } from "../FixButton";
import { TotalCard } from "../TotalCard";
import { FILTERS, linesFor, nextWeekDays, squadSize, totals, type FilterId, type NeedLine } from "../needsYouRules";
import { remindAllLink } from "../remind";
import { assignFollowUp, clearFollowUp, type FollowUpAssignment } from "../../club/coachingTeamService";
import { CoachFilterBar } from "../../shared/CoachFilterBar";
import { filterLines, resolveFilter, squadsInView } from "../../shared/coachFilter";
import { useCoachFilter } from "../../shared/useCoachFilter";
import { useCoachingTeam, type CoachingTeam } from "../../shared/useCoachingTeam";
import { LoadError } from "../../shared/LoadError";

/** What the ✓ does, said in full: it only hides the line. */
const HIDE_TIP = "Hides this line on this browser until tomorrow; it doesn't fix it";

/** Who a follow-up is assigned to, in words. Someone who isn't a coach now is still named, and said to be. */
function assignedText(a: FollowUpAssignment, team: CoachingTeam): string {
  if (team.myId !== "" && a.coachId === team.myId) return "Assigned to you";
  const name = team.people.get(a.coachId) ?? "someone";
  return team.coaches.some((c) => c.id === a.coachId) ? `Assigned to ${name}` : `Assigned to ${name} (no longer a coach)`;
}

interface Assignment {
  value: FollowUpAssignment | undefined;
  team: CoachingTeam;
  error: string | null;
  busy: boolean;
  onAssign: (coachId: string) => void;
  onClear: () => void;
}

/** What assigning a line looks like: who has it, "Assign to…" and "Unassign" for owners and co-owners, "Clear" for the assignee. */
function AssignRow({ line, assignment: { value, team, error, busy, onAssign, onClear } }: { line: NeedLine; assignment: Assignment }) {
  const mine = value !== undefined && team.myId !== "" && value.coachId === team.myId;
  if (!value && !team.canManage) return null;
  return (
    <div className="ny-assign">
      {value && <span className="ny-assigned">{assignedText(value, team)}</span>}
      {team.canManage && (
        <select className="cmp-select ny-assign-select" aria-label={`Assign ${line.name} to…`} value="" disabled={busy} onChange={(e) => e.target.value !== "" && onAssign(e.target.value)}>
          <option value="">Assign to…</option>
          {team.coaches.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      )}
      {value && team.canManage && (
        <button type="button" className="cal-text-button" aria-label={`Unassign ${line.name}`} disabled={busy} onClick={onClear}>Unassign</button>
      )}
      {mine && !team.canManage && (
        <button type="button" className="cal-text-button" aria-label={`Clear assignment for ${line.name}`} disabled={busy} onClick={onClear}>Clear</button>
      )}
      {error && <p className="cal-error" role="alert">{error}</p>}
    </div>
  );
}

function LineRowV2({ line, today, expanded, onToggle, onClear, assignment }: { line: NeedLine; today: Date; expanded: boolean; onToggle: () => void; onClear: () => void; assignment: Assignment }) {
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
      <AssignRow line={line} assignment={assignment} />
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

/** Needs you: today's content in the wide layout, each line saying when its session is and since when
 * it has been open, and a ✓ that says what it does. The Coach and Squad filters narrow the lines; owners and co-owners assign a line to a coach. */
export function NeedsYouPageV2({ clubId, client }: { clubId?: string; client?: SupabaseClient } = {}) {
  const needs = useNeedsYou();
  const team = useCoachingTeam(clubId, client);
  const [coachFilter, setCoachFilter] = useCoachFilter();
  const [assignError, setAssignError] = useState<{ key: string; message: string } | null>(null);
  const { data, error, today, open, done, refresh, progress } = needs;
  const [filter, setFilter] = useState<FilterId>("all");
  const [expanded, setExpanded] = useState<string | null>(null);

  const hadData = useRef(data !== null);
  useEffect(() => {
    if (hadData.current) refresh();
  }, [refresh]);

  const effective = useMemo(
    () => resolveFilter(coachFilter, team.coaches.map((c) => c.id), team.squads.map((x) => x.id), team.ready, team.myId),
    [coachFilter, team.coaches, team.squads, team.ready, team.myId],
  );
  const view = useMemo(() => squadsInView(effective, team.squadCoaches, team.myId), [effective, team.squadCoaches, team.myId]);
  // Today's lines are the only ones an assignment can show on: one whose cause is fixed has no line, so it isn't shown.
  const assignedTo = (line: NeedLine) => team.followUps.get(line.key);
  const assignedToMe = (line: NeedLine) => team.myId !== "" && assignedTo(line)?.coachId === team.myId;
  // One scope for the list, the chips and the totals, so they can't disagree. A line assigned to you stays in it unless you
  // narrowed to a squad yourself.
  const scope = (all: NeedLine[]) => {
    const inView = new Set(filterLines(all, view, team.squadsOf));
    const kept = all.filter((l) => inView.has(l) || (effective.squad === "all" && assignedToMe(l)));
    return [...kept.filter(assignedToMe), ...kept.filter((l) => !assignedToMe(l))];
  };
  const scoped = open ? scope(open) : [];
  const shown = linesFor(scoped, filter);

  // The totals count only the rowers in view, Getting faster included (the context works that tally out for them).
  const inViewIds = view === null || !data ? null : new Set(data.members.filter((m) => team.squadsOf(m.id).some((id) => view.has(id))).map((m) => m.id));
  const totalsData = data && inViewIds ? { ...data, members: data.members.filter((m) => inViewIds.has(m.id)) } : data;
  const tally = inViewIds ? needs.tallyFor(inViewIds) : progress.tally;
  // Only a filter that narrows is named: "Me" with no squads linked shows everyone.
  const coachName = effective.coach === "me" ? "Me" : team.coaches.find((c) => c.id === effective.coach)?.name;
  const squadName = team.squads.find((x) => x.id === effective.squad)?.name;
  const showing = view === null ? null : [effective.coach === "all" ? undefined : coachName, squadName].filter((x): x is string => !!x).join(" · ") || null;
  const [busyKey, setBusyKey] = useState<string | null>(null);

  async function change(line: NeedLine, write: (sb: SupabaseClient) => Promise<void>) {
    if (!clubId) return;
    setAssignError(null);
    setBusyKey(line.key);
    try {
      await write(client ?? getSupabase());
      team.reload();
    } catch (e) {
      setAssignError({ key: line.key, message: e instanceof Error && e.message ? e.message : "Couldn’t save that." });
    } finally {
      setBusyKey(null);
    }
  }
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
        <AddMenu day={today} primary />
      </header>
      <CoachFilterBar
        filter={coachFilter} onChange={setCoachFilter} coaches={team.coaches} squads={team.squads.map((x) => ({ id: x.id, name: x.name }))}
        squadCoaches={team.squadCoaches} myId={team.myId} loaded={team.ready}
        error={team.error} onRetry={team.reload}
      />

      {error && (
        <LoadError what="Needs you" detail={error.replace(/^Couldn’t load Needs you\.\s*/, "")} onRetry={() => refresh(true)} />
      )}
      {!data && !error && <p className="cal-note" aria-busy="true">Loading…</p>}

      {data && open && (
        <>
          {progress.note && <p className="cal-error" role="alert">{progress.note}</p>}
          {progress.status === "loading" && <p className="cal-note" aria-busy="true">Working out who isn’t getting faster…</p>}
          {showing !== null && <p className="cal-note ny-showing">{`Showing: ${showing}`}</p>}
          <div className="ny-totals">
            {totals(totalsData ?? data, scope(needs.lines), today, { status: progress.status, tally }).map((t) => (
              <TotalCard key={t.filter} total={{ ...t, value: t.value === "–" ? "—" : t.value }} picked={filter === t.filter} onPick={() => setFilter(filter === t.filter ? "all" : t.filter)} />
            ))}
          </div>
          <div className="ny-body">
            <div className="ny-list">
              <div className="ny-chips" role="group" aria-label="Show">
                {FILTERS.filter((f) => f.live).map((f) => (
                  <button key={f.id} type="button" className={filter === f.id ? "ny-chip ny-chip-on" : "ny-chip"} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
                    {f.label} · <span className="num">{f.id === "notImproving" && progress.status === "loading" ? "…" : f.id === "notImproving" && progress.status === "failed" ? "—" : linesFor(scoped, f.id).length}</span>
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
                        assignment={{
                          value: assignedTo(line), team, busy: busyKey === line.key, error: assignError?.key === line.key ? assignError.message : null,
                          onAssign: (coachId) => void change(line, (sb) => assignFollowUp(sb, clubId ?? "", line.key, coachId)),
                          onClear: () => void change(line, (sb) => clearFollowUp(sb, clubId ?? "", line.key)),
                        }}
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
