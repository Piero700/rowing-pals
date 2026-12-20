import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { getSupabase } from "../../lib/supabase";
import { links } from "../calendar/calendarLinks";
import { assignFollowUp, clearFollowUp } from "../club/coachingTeamService";
import { firstName, initials } from "../rules/names";
import { GROUP_NAMES } from "../rules/rowerGroup";
import { announce } from "../shared/announce";
import { countText } from "../shared/display";
import type { CoachingTeam } from "../shared/useCoachingTeam";
import { useFilterPath } from "../shared/useCoachFilter";
import { FixButton } from "./FixButton";
import type { NeedGroup, NeedsDoing } from "./needsDoing";
import { lineContext } from "./needsContext";
import { useNeedsYou } from "./NeedsYouContext";
import { lineText, type NeedLine } from "./needsYouRules";
import { messageLink, remindAllLink } from "./remind";

/** A group's one action. One line keeps its own; more share one that deals with them together. */
function GroupAction({ group, myId, client }: { group: NeedGroup; myId: string; client?: SupabaseClient }) {
  const path = useFilterPath();
  const [first] = group.lines;
  if (group.lines.length === 1) return <FixButton line={first} mine={myId !== "" && first.rowerId === myId} client={client} />;
  // Nobody sends themself a reminder.
  const names = group.lines.filter((l) => l.rowerId !== myId).map((l) => firstName(l.name));
  switch (group.kind) {
    case "notAnswered":
      return <a className="ny-fix" href={remindAllLink(names, first.week?.name)} target="_blank" rel="noopener noreferrer">Remind all</a>;
    case "noErgPosts":
      return <a className="ny-fix" href={messageLink(names)} target="_blank" rel="noopener noreferrer">Message them</a>;
    case "comingLess":
      return <Link className="ny-fix" to={path(links.attendanceWeeks)}>See attendance</Link>;
    case "notFaster":
      return <Link className="ny-fix" to={path(links.rowers)}>Compare</Link>;
    default:
      return first.sessionId ? <Link className="ny-fix" to={links.waterSession(first.sessionId)}>Crew boats</Link> : null;
  }
}

/** Who a group is assigned to, in words. Someone who isn't a coach now is still named, and said to be. */
function assignedText(coachId: string, team: CoachingTeam): string {
  if (team.myId !== "" && coachId === team.myId) return "Assigned to you";
  const name = team.people.get(coachId) ?? "someone";
  return team.coaches.some((c) => c.id === coachId) ? `Assigned to ${name}` : `Assigned to ${name} (no longer a coach)`;
}

interface Actions {
  team: CoachingTeam;
  today: Date;
  busy: boolean;
  /** Runs one change to these lines, keeping its failure beside `key`. */
  run: (key: string, change: (sb: SupabaseClient) => Promise<void>) => void;
  onTick: (key: string, lines: readonly NeedLine[], label: string) => void;
  clubId: string;
  client?: SupabaseClient;
}

/** Who has it. For owners and co-owners a menu: "Assign to…", or who has it now with Unassign in it. Anyone else reads who
 * has it, and the coach who has it can clear it. */
function Assign({ group, label, actions: { team, busy, run, clubId } }: { group: NeedGroup; label: string; actions: Actions }) {
  const coachId = group.assignment?.coachId ?? "";
  const mine = team.myId !== "" && coachId === team.myId;
  const each = (write: (sb: SupabaseClient, key: string) => Promise<void>) => run(group.key, async (sb) => {
    await Promise.all(group.lines.map((l) => write(sb, l.key)));
  });
  const clear = () => each((sb, key) => clearFollowUp(sb, clubId, key));
  // One coach has nobody to hand it to, but can take back what was handed out before.
  if (team.canManage && (team.coaches.length > 1 || coachId)) {
    const others = team.coaches.filter((c) => c.id !== coachId);
    return (
      <select data-line={group.lines[0].key} className={coachId ? "cmp-select nd-assign nd-assigned" : "cmp-select nd-assign"} value={coachId} disabled={busy}
        aria-label={coachId ? `${label}: ${assignedText(coachId, team)}` : `Assign ${label} to…`}
        onChange={(e) => (e.target.value === "" ? clear() : each((sb, key) => assignFollowUp(sb, clubId, key, e.target.value)))}>
        <option value="">{coachId ? "Unassign" : "Assign to…"}</option>
        {coachId && <option value={coachId}>{assignedText(coachId, team)}</option>}
        {others.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
    );
  }
  if (!coachId) return null;
  return (
    <>
      <span className="ny-assigned">{assignedText(coachId, team)}</span>
      {mine && <button type="button" className="cal-text-button" aria-label={`Clear assignment for ${label}`} disabled={busy} onClick={clear}>Clear</button>}
    </>
  );
}

const contextOf = (line: NeedLine, today: Date): string => {
  const { when, since } = lineContext(line, today);
  return [when, since].filter(Boolean).join(" · ");
};

/** The small print of one line: the facts behind it. */
function Facts({ line }: { line: NeedLine }) {
  if (line.facts.length === 0) return null;
  return (
    <dl className="ny-facts">
      {line.facts.map((f) => (
        <div key={f.label} className="ny-fact">
          <dt>{f.label}</dt>
          <dd className={f.tone === "warn" ? "num ny-warn" : "num"}>{f.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Tick({ label, busy, onClick }: { label: string; busy: boolean; onClick: () => void }) {
  return <button type="button" className="nd-tick" aria-label={`Done: ${label}`} title="Done" disabled={busy} onClick={onClick}>✓</button>;
}

/** One rower or boat inside an open group. */
function Member({ line, groupKey, actions: { team, today, busy, onTick, client } }: { line: NeedLine; groupKey: string; actions: Actions }) {
  return (
    <li className="nd-member">
      <span className="nd-member-name">{line.name}</span>
      <span className="ny-line-why num">{lineText(line, team.myId)}</span>
      <span className="ny-line-context num">{contextOf(line, today)}</span>
      <FixButton line={line} mine={team.myId !== "" && line.rowerId === team.myId} client={client} />
      <Tick label={line.name} busy={busy} onClick={() => onTick(groupKey, [line], line.name)} />
    </li>
  );
}

function Group({ group, actions, error }: { group: NeedGroup; actions: Actions; error: string | null }) {
  const [open, setOpen] = useState(false);
  const { team, today, busy, onTick } = actions;
  const [first] = group.lines;
  const single = group.lines.length === 1;
  const label = single ? first.name : group.text;
  const opens = !single || first.facts.length > 0;
  // A boats group is about one outing, so it says when; a group of rowers has no one time.
  const context = single || group.kind === "boatUnfinished" ? contextOf(first, today) : "";
  const text: ReactNode = (
    <>
      {single ? (
        <>
          <span className="ny-line-name">
            <strong>{first.name}</strong>
            {first.group && <span className={`ny-group ny-group-${first.group}`}>{GROUP_NAMES[first.group]}</span>}
          </span>
          <span className="ny-line-why num">{lineText(first, team.myId)}</span>
        </>
      ) : <span className="ny-line-name num"><strong>{group.text}</strong></span>}
      {context !== "" && <span className="ny-line-context num">{context}</span>}
    </>
  );
  return (
    <li className="ny-line">
      <div className="ny-line-main nd-main">
        <span className={`ny-avatar num ny-avatar-${(single && first.group) || "boat"}`} aria-hidden="true">{single ? first.badge ?? initials(first.name) : group.lines.length}</span>
        {opens
          ? <button type="button" className="ny-line-text" aria-expanded={open} onClick={() => setOpen(!open)}>{text}</button>
          : <div className="ny-line-text nd-text-still">{text}</div>}
        <Assign group={group} label={label} actions={actions} />
        <GroupAction group={group} myId={team.myId} client={actions.client} />
        <Tick label={label} busy={busy} onClick={() => onTick(group.key, group.lines, label)} />
      </div>
      {error && <p className="cal-error nd-error" role="alert">{error}</p>}
      {open && single && <Facts line={first} />}
      {open && !single && <ul className="nd-members">{group.lines.map((l) => <Member key={l.key} line={l} groupKey={group.key} actions={actions} />)}</ul>}
    </li>
  );
}

/** Needs doing (decision 130): what is left for the week on show and the next, each with its one action, a ✓ that takes it
 * off every coach's list while nothing about it changes, and who it's assigned to. Undo, at the foot, brings a ✓ back. */
export function NeedsDoingList({ clubId, doing, client }: { clubId: string; doing: NeedsDoing | null; client?: SupabaseClient }) {
  const { team, today, tick, progress } = useNeedsYou();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ key: string; message: string } | null>(null);
  const [showDone, setShowDone] = useState(false);
  const doneToggle = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  // An assigned line can move to another group, which draws its menu again: the keyboard stays on that line's menu.
  const assigned = useRef<{ line: string; before: NeedsDoing | null } | null>(null);
  useEffect(() => {
    const now = assigned.current;
    if (!now || busy) return;
    if (document.activeElement === document.body) {
      [...document.querySelectorAll<HTMLElement>("select[data-line]")].find((x) => x.dataset.line === now.line)?.focus({ preventScroll: true });
    }
    if (doing !== now.before) assigned.current = null;
  }, [busy, doing]);

  const attempt = async (key: string, change: () => Promise<void>): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      await change();
      return true;
    } catch (e) {
      setError({ key, message: e instanceof Error && e.message ? e.message : "Couldn’t save that. Check your connection and try again." });
      return false;
    } finally {
      setBusy(false);
    }
  };
  const actions: Actions = {
    team, today, busy, clubId, client,
    run: (key, change) => void attempt(key, async () => {
      assigned.current = { line: doing?.open.find((g) => g.key === key)?.lines[0].key ?? "", before: doing };
      try {
        await change(client ?? getSupabase());
      } finally {
        team.reload();
      }
    }),
    onTick: (key, lines, label) => void attempt(key, () => tick(lines, true)).then((ok) => {
      if (!ok) return;
      announce(`Done: ${label}. Undo is at the foot of the list.`);
      setShowDone(true);
      // The ✓ that was pressed has gone with its line: the keyboard goes on from what brings it back.
      setTimeout(() => doneToggle.current?.focus({ preventScroll: true }), 0);
    }),
  };
  const undo = (group: NeedGroup) => void attempt(group.key, () => tick(group.lines, false)).then((ok) => {
    if (!ok) return;
    announce("Back on the list.");
    // Its Undo has gone with it: the keyboard goes on from the top of the list.
    setTimeout(() => heading.current?.focus({ preventScroll: true }), 0);
  });

  // An error whose line is no longer listed (or an Undo's) shows at the foot instead.
  const loose = error && !doing?.open.some((g) => g.key === error.key) ? error.message : null;
  return (
    <section className="nd" aria-labelledby="nd-title">
      <h2 ref={heading} tabIndex={-1} id="nd-title" className="nd-title">Needs doing{" "}{doing && <span className="nd-count num">{doing.open.length}</span>}</h2>
      {progress.note && <p className="cal-error" role="alert">{progress.note}</p>}
      <div className="ny-card">
        {!doing && <p className="ny-empty" aria-busy="true">Loading…</p>}
        {doing && doing.open.length === 0 && (
          <p className="ny-empty">{progress.status === "loading" ? "Working out the 2k trends…" : "Nothing left to do for these two weeks."}</p>
        )}
        {doing && doing.open.length > 0 && (
          <ul className="ny-lines">
            {doing.open.map((g) => <Group key={g.key} group={g} actions={actions} error={error?.key === g.key ? error.message : null} />)}
          </ul>
        )}
      </div>
      {loose && <p className="cal-error" role="alert">{loose}</p>}
      {doing && doing.done.length > 0 && (
        <div className="nd-done">
          <button ref={doneToggle} type="button" className="cal-text-button num" aria-expanded={showDone} onClick={() => setShowDone(!showDone)}>
            {showDone ? "Hide done" : `Show ${countText(doing.done.length, "done", "done")}`}
          </button>
          {showDone && (
            <ul className="nd-done-list">
              {doing.done.map((g) => {
                const label = g.lines.length === 1 ? `${g.lines[0].name}: ${lineText(g.lines[0], team.myId)}` : g.text;
                return (
                  <li key={g.key} className="nd-done-row">
                    <span className="num">{label}</span>
                    <button type="button" className="cal-text-button" aria-label={`Undo: ${label}`} disabled={busy} onClick={() => undo(g)}>Undo</button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
