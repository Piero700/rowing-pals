import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { links } from "../calendar/calendarLinks";
import { useNeedsYou } from "../needs/NeedsYouContext";
import { remindAllLink } from "../needs/remind";
import { dayLabel, parseDay } from "../rules/calendarRules";
import { firstName } from "../rules/names";
import { startOfDay } from "../rules/dates";
import { CoachFilterBar } from "../shared/CoachFilterBar";
import { filterToParams, paramsToFilter, resolveFilter, type CoachFilter } from "../shared/coachFilter";
import { countText, partsText } from "../shared/display";
import { useToday } from "../shared/useToday";
import { useCoachingTeam } from "../shared/useCoachingTeam";
import { attentionCard, comingGroups, lastWindow, nextWindow, plannedCard, recordsCard, windowWorkouts } from "./clubOverview";
import { useOverviewData, type Source } from "./useOverviewData";
import { LoadError } from "../shared/LoadError";

/** One card: its heading with the period it covers, and its own loading, error and Try again. */
function Card({ title, period, source, onRetry, children }: { title: string; period: string; source: Source<unknown> | { status: "ready" }; onRetry: () => void; children: ReactNode }) {
  return (
    <section className="ov-card" aria-label={title}>
      <h2 className="ov-title">
        {title} <span className="ov-period num">{period}</span>
      </h2>
      {source.status === "loading" && <p className="cal-note" aria-busy="true">Loading…</p>}
      {source.status === "error" && (
        <LoadError what={title.toLowerCase()} detail={source.message} onRetry={onRetry} />
      )}
      {source.status === "ready" && children}
    </section>
  );
}

/** A number that opens the page behind it. */
const Num = ({ to, label, children }: { to: string; label: string; children: ReactNode }) => (
  <Link className="ov-num num" to={to} aria-label={label}>{children}</Link>
);

/** The cards' own status: the first source still loading, else the first failed one (with its retry), else ready. */
function combine(sources: { source: Source<unknown>; retry: () => void }[]): { status: "loading" } | { status: "error"; message: string; retry: () => void } | { status: "ready" } {
  const failed = sources.find((s) => s.source.status === "error");
  if (failed && failed.source.status === "error") return { status: "error", message: failed.source.message, retry: failed.retry };
  return sources.some((s) => s.source.status === "loading") ? { status: "loading" } : { status: "ready" };
}

/** The Club overview: four cards for the next 7 days and the last 7, each number opening the page
 * behind it. The Coach and Squad filter narrows every card; a coach who isn't an owner or co-owner starts on "Me" once the
 * club has squad coaches (the address's own `coach` wins). */
export function ClubOverviewPage({ clubId, client, now }: { clubId: string; client?: SupabaseClient; now?: Date }) {
  const needs = useNeedsYou();
  const team = useCoachingTeam(clubId, client);
  const todayText = useToday(now);
  const today = useMemo(() => startOfDay(parseDay(todayText) ?? new Date()), [todayText]);
  const data = useOverviewData(clubId, today, client);
  const [params, setParams] = useSearchParams();

  const hadData = useRef(needs.data !== null);
  const { refresh } = needs;
  useEffect(() => {
    if (hadData.current) refresh();
  }, [refresh]);

  const startsOnMe = team.ready && team.squadCoaches.size > 0 && !team.canManage && team.coaches.some((c) => c.id === team.myId);
  const requested: CoachFilter = { ...paramsToFilter(params), ...(startsOnMe && !params.has("coach") ? { coach: "me" } : {}) };
  const filter = resolveFilter(requested, team.coaches.map((c) => c.id), team.squads.map((s) => s.id), team.ready, team.myId);
  const onChange = (f: CoachFilter) => {
    const next = filterToParams(params, f);
    // Choosing All where Me is the start must stay All: the address says so.
    if (f.coach === "all" && startsOnMe) next.set("coach", "all");
    setParams(next);
  };

  const withQuery = (path: string, f: CoachFilter) => {
    const q = filterToParams(new URLSearchParams(), f).toString();
    return q === "" ? path : `${path}?${q}`;
  };
  // A row opens Needs you on its own squad or coach; one with no id (Boats, No squad) opens it plain.
  const squadLink = (squadId: string | null) => withQuery("/", { coach: "all", squad: squadId ?? "all" });
  const coachLink = (coachId: string) => withQuery("/", { coach: coachId, squad: "all" });
  const needsLink = withQuery("/", filter);
  const calendarLink = withQuery("/calendar", filter);

  const month = data.month.status === "ready" ? data.month.value : null;
  const boats = data.boats.status === "ready" ? data.boats.value : [];
  const marks = data.marks.status === "ready" ? data.marks.value : [];
  const workouts = data.workouts.status === "ready" ? data.workouts.value : [];
  const members = data.members.status === "ready" ? data.members.value : [];
  const base = { squads: team.squads, filter, squadCoaches: team.squadCoaches, myId: team.myId };
  const teamSource: Source<true> = team.error ? { status: "error", message: team.error } : team.ready ? { status: "ready", value: true } : { status: "loading" };

  const planned = month ? plannedCard({ month, boats, ...base }, today) : null;
  const coming = month ? comingGroups({ month, members, ...base }, today) : [];
  const records = month ? recordsCard({ month, marks, workouts, ...base }, today) : null;
  const attention = needs.open ? attentionCard({ lines: needs.open, followUps: team.followUps, coaches: team.coaches, people: team.people, ...base }) : null;

  const workoutsInWindow = windowWorkouts({ workouts, ...base }, today).length;
  const next = nextWindow(today);
  const last = lastWindow(today);
  const needsSource: Source<true> = needs.error ? { status: "error", message: needs.error } : needs.open ? { status: "ready", value: true } : { status: "loading" };
  const unanswered = (ids: string[]) => ids.map((id) => firstName(team.people.get(id) ?? members.find((m) => m.id === id)?.displayName ?? ""));

  const plannedStatus = combine([{ source: data.month, retry: data.retry.month }, { source: data.boats, retry: data.retry.boats }, { source: teamSource, retry: team.reload }]);
  const comingStatus = combine([{ source: data.month, retry: data.retry.month }, { source: data.members, retry: data.retry.members }, { source: teamSource, retry: team.reload }]);
  const recordsStatus = combine([
    { source: data.month, retry: data.retry.month }, { source: data.marks, retry: data.retry.marks },
    { source: data.workouts, retry: data.retry.workouts }, { source: teamSource, retry: team.reload },
  ]);
  const attentionStatus = combine([{ source: needsSource, retry: () => refresh(true) }, { source: teamSource, retry: team.reload }]);
  const noCheckIns = records !== null && records.workouts === 0 && workoutsInWindow > 0;
  const period = (from: Date, to: Date) => `${dayLabel(from)} – ${dayLabel(new Date(to.getFullYear(), to.getMonth(), to.getDate() - 1))}`;
  const retryOf = (s: ReturnType<typeof combine>) => (s.status === "error" ? s.retry : () => {});

  return (
    <section className="coach-page ov-page">
      <header className="ny-head">
        <div className="ny-head-text">
          <h1>Club overview</h1>
        </div>
      </header>
      <CoachFilterBar
        filter={requested} onChange={onChange} coaches={team.coaches} squads={team.squads.map((s) => ({ id: s.id, name: s.name }))}
        squadCoaches={team.squadCoaches} myId={team.myId} loaded={team.ready}
        error={team.error} onRetry={team.reload}
      />
      <div className="ov-grid">
        <Card title="Sessions planned and crewed" period={`Next 7 days · ${period(next.from, next.to)}`} source={plannedStatus} onRetry={retryOf(plannedStatus)}>
          {planned && (
            <ul className="ov-rows">
              <li><Num to={calendarLink} label={countText(planned.practices, "session")}>{planned.practices}</Num> sessions planned</li>
              <li><Num to={calendarLink} label={`${planned.withBoats} with boats`}>{planned.withBoats}</Num> with boats</li>
              <li><Num to={calendarLink} label={countText(planned.emptySeats, "empty seat")}>{planned.emptySeats}</Num> empty seats</li>
            </ul>
          )}
        </Card>

        <Card title="Who’s coming" period={`Next 7 days · ${period(next.from, next.to)}`} source={comingStatus} onRetry={retryOf(comingStatus)}>
          {coming.length === 0 ? (
            <p className="ov-empty">{partsText(0, 0)}</p>
          ) : (
            <ul className="ov-rows">
              {coming.map((g) => (
                <li key={g.name}>
                  <span className="ov-name">{g.name}</span>
                  <Num to={links.availability} label={`${g.name}: ${partsText(g.answered, g.of)} answered`}>{partsText(g.answered, g.of)}</Num>
                  {g.unansweredIds.length > 0 && (
                    <a className="cal-text-button" href={remindAllLink(unanswered(g.unansweredIds))} target="_blank" rel="noopener noreferrer" aria-label={`Remind ${g.name}`}>Remind</a>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Records up to date" period={`Last 7 days · ${period(last.from, last.to)}`} source={recordsStatus} onRetry={retryOf(recordsStatus)}>
          {records && (
            <ul className="ov-rows">
              <li>
                <span className="ov-name">Registers taken</span>
                <Num to={records.firstUntaken ? links.register(records.firstUntaken) : links.attendance} label={`Registers taken: ${partsText(records.registersTaken, records.pastPractices)}`}>{partsText(records.registersTaken, records.pastPractices)}</Num>
              </li>
              <li>
                <span className="ov-name">Erg sessions complete</span>
                <Num to="/workouts" label={`Erg sessions complete: ${noCheckIns ? "No check-ins yet" : partsText(records.workoutsComplete, records.workouts)}`}>{noCheckIns ? "No check-ins yet" : partsText(records.workoutsComplete, records.workouts)}</Num>
              </li>
            </ul>
          )}
        </Card>

        <Card title="Who needs attention" period="Open now" source={attentionStatus} onRetry={retryOf(attentionStatus)}>
          {attention && (
            attention.bySquad.length === 0 && attention.unassigned === 0 ? (
              <p className="ov-empty">Nothing needs attention.</p>
            ) : (
              <>
                <ul className="ov-rows" aria-label="By squad">
                  {attention.bySquad.map((s) => (
                    <li key={s.name}><span className="ov-name">{s.name}</span><Num to={squadLink(s.squadId)} label={`${s.name}: ${countText(s.count, "line")}`}>{s.count}</Num></li>
                  ))}
                </ul>
                <ul className="ov-rows" aria-label="By coach">
                  {attention.byCoach.map((c) => (
                    <li key={c.coachId}><span className="ov-name">{c.name}</span><Num to={team.coaches.some((x) => x.id === c.coachId) ? coachLink(c.coachId) : "/"} label={`${c.name}: ${c.assigned} assigned`}>{c.assigned}</Num></li>
                  ))}
                  <li><span className="ov-name">Unassigned</span><Num to={needsLink} label={`${attention.unassigned} unassigned`}>{attention.unassigned}</Num></li>
                </ul>
                <p className="ov-flagged"><Num to={needsLink} label={countText(attention.flaggedRowers, "rower") + " flagged"}>{attention.flaggedRowers}</Num> rowers flagged</p>
              </>
            )
          )}
        </Card>
      </div>
    </section>
  );
}
