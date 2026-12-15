import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { getSupabase } from "../../lib/supabase";
import { availableGroups, weekGroups } from "../rules/availabilityRules";
import { answersOf } from "../needs/needsYouRules";
import { addDays, counts as practiceCounts, dayLabel, dayText, parseDay, shortDay, weekStart } from "../rules/calendarRules";
import type { ClubMember, Practice } from "../rules/calendarTypes";
import type { RowerGroup } from "../rules/rowerGroup";
import { useWide } from "../shell/useWide";
import { AskCrewSection } from "./AskCrewSection";
import { Glance, Races, SessionSection } from "./AvailabilitySections";
import { CoachFilterBar } from "../shared/CoachFilterBar";
import { filterPractices, resolveFilter, squadsInView } from "../shared/coachFilter";
import { useCoachFilter, useFilterPath } from "../shared/useCoachFilter";
import { useCoachingTeam } from "../shared/useCoachingTeam";
import { loadAvailabilityWeek, loadMembers, type AvailabilityWeek } from "./calendarService";
import { links } from "./calendarLinks";
import type { AvailabilityWeekData } from "./calendarTypes";
import { GroupCard } from "./GroupCard";

type Loaded = { week: AvailabilityWeekData; members: ClubMember[] };

const toMap = <T,>(record: Record<string, T>): Map<string, T> => new Map(Object.entries(record));

/** Who's available (AvailabilityView; decision 123), from the Calendar's header: the week and squads you came from, the week's ticks
 * for each rower in four groups (open and close each), every session at a glance, the picked session's Available list
 * by group, and the races coming up. */
export function WhosAvailablePage({ clubId, client, now }: { clubId: string; client?: SupabaseClient; now?: Date }) {
  const wide = useWide();
  const [query, setQuery] = useSearchParams();
  // The week is in the address, so the page opens on the one you came from: `this`, `next` or a day in it.
  const asked = query.get("week");
  const which: AvailabilityWeek = useMemo(() => (asked === "this" || asked === "next" ? asked : (asked && parseDay(asked)) || "next"), [asked]);
  const setWhich = (week: "this" | "next") => {
    const q = new URLSearchParams(query);
    q.set("week", week);
    setQuery(q, { replace: true });
  };
  const team = useCoachingTeam(clubId, client);
  const [coachFilter, setCoachFilter] = useCoachFilter();
  const keep = useFilterPath();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [closedWeek, setClosedWeek] = useState<Set<string>>(new Set());
  const [closedList, setClosedList] = useState<Set<string>>(new Set());

  // Only the load for the week on show applies: a slower answer for the other week is dropped, and its rows never sit
  // under this week's heading.
  useEffect(() => {
    let current = true;
    setLoaded(null);
    setError(null);
    setSelectedId(null);
    (async () => {
      try {
        const supabase = client ?? getSupabase();
        const [week, members] = await Promise.all([loadAvailabilityWeek(supabase, clubId, which, now ?? new Date()), loadMembers(supabase, clubId)]);
        if (current) setLoaded({ week, members });
      } catch (e) {
        if (current) setError(`Couldn’t load availability. ${e instanceof Error ? e.message : ""}`.trim());
      }
    })();
    return () => {
      current = false;
    };
  }, [client, clubId, which, now, tries]);

  const effective = useMemo(
    () => resolveFilter(coachFilter, team.coaches.map((c) => c.id), team.squads.map((x) => x.id), team.ready, team.myId),
    [coachFilter, team.coaches, team.squads, team.ready, team.myId],
  );
  const inView = useMemo(() => squadsInView(effective, team.squadCoaches, team.myId), [effective, team.squadCoaches, team.myId]);
  const members = useMemo(() => {
    const all = loaded?.members ?? [];
    return inView === null ? all : all.filter((m) => team.squadsOf(m.id).some((id) => inView.has(id)));
  }, [loaded, inView, team]);
  const week = useMemo(() => {
    if (!loaded || inView === null) return loaded?.week ?? null;
    const ids = new Set(members.map((m) => m.id));
    const only = (audiences: Record<string, Set<string>>) =>
      Object.fromEntries(Object.entries(audiences).map(([id, people]) => [id, new Set([...people].filter((u) => ids.has(u)))]));
    const w = loaded.week;
    return {
      ...w, practices: filterPractices(w.practices, inView), audiences: only(w.audiences),
      events: filterPractices(w.events, inView), eventAudiences: only(w.eventAudiences),
    };
  }, [loaded, inView, members]);
  const model = useMemo(() => {
    if (!week) return null;
    const audiences = toMap(week.audiences);
    const responses = toMap(week.responses);
    const answers = [...answersOf(week).values()];
    return { audiences, responses, everyone: answers.length, answeredCount: answers.filter((a) => a.answered === a.of).length, groups: weekGroups(members, week.practices, audiences, responses) };
  }, [week, members]);

  const instant = (now ?? new Date()).getTime();
  const selected: Practice | null = week
    ? week.practices.find((p) => p.id === selectedId) ?? week.practices.find((p) => p.endsAt.getTime() > instant) ?? week.practices[0] ?? null
    : null;

  const toggle = (set: Set<string>, setter: (s: Set<string>) => void) => (group: RowerGroup | string) => {
    const next = new Set(set);
    if (!next.delete(group)) next.add(group);
    setter(next);
  };

  const session = selected && model && loaded && (
    <>
    <SessionSection practice={selected} closed={closedList} onToggle={toggle(closedList, setClosedList)}
      groups={availableGroups(selected, members, model.audiences.get(selected.id) ?? new Set(), model.responses.get(selected.id) ?? [])} />
    <AskCrewSection key={selected.id} practice={selected} members={loaded.members} client={client} now={now ?? new Date()}
      audience={members.filter((m) => model.audiences.get(selected.id)?.has(m.id))} responses={loaded.week.responses[selected.id] ?? []} />
    </>
  );

  const coachName = effective.coach === "me" ? "Your squads" : team.coaches.find((c) => c.id === effective.coach)?.name;
  const who = inView === null ? "Whole club" : team.squads.find((x) => x.id === effective.squad)?.name ?? coachName ?? "Whole club";
  // Pressed by the days on show, so a link to this week's Wednesday still reads This week.
  const firstDay = week ? dayText(week.days[0]) : null;
  const thisStart = week ? weekStart(now ?? new Date(), week.weekStartsOn) : null;
  const isThis = thisStart ? firstDay === dayText(thisStart) : which === "this";
  const isNext = thisStart ? firstDay === dayText(addDays(thisStart, 7)) : which === "next";
  let caption = "";
  if (week && model) {
    const range = `${dayLabel(week.days[0])} – ${dayLabel(week.days[6])}`;
    caption = week.practices.length === 0 ? range
      : `${range} · ${model.answeredCount} of ${model.everyone} rower${model.everyone === 1 ? " has" : "s have"} answered every session · ${who}`;
  }

  return (
    <section className="coach-page av-page">
      <div className="cal-head">
        <h1>Who’s available</h1>
        <div className="cal-head-actions">
          <Link className="cal-head-button" to={links.shareWeek}>Share week</Link>
          <Link className="cal-head-button" to={keep(week ? links.day(week.days[0]) : "/calendar")}>Calendar</Link>
        </div>
      </div>
      <div className="av-weeks" role="group" aria-label="Week">
        <button type="button" className="pe-chip" aria-pressed={isThis} onClick={() => setWhich("this")}>This week</button>
        <button type="button" className="pe-chip" aria-pressed={isNext} onClick={() => setWhich("next")}>Next week</button>
        {week && !isThis && !isNext && <button type="button" className="pe-chip num" aria-pressed="true">Week of {shortDay(week.days[0])}</button>}
      </div>
      <CoachFilterBar
        filter={coachFilter} onChange={setCoachFilter} coaches={team.coaches} squads={team.squads.map((x) => ({ id: x.id, name: x.name }))}
        squadCoaches={team.squadCoaches} myId={team.myId} loaded={team.ready} error={team.error} onRetry={team.reload}
      />
      {caption && <p className="cal-note num">{caption}</p>}
      {error && (
        <div className="cal-error-row">
          <p className="cal-error" role="alert">{error}</p>
          <button type="button" className="cal-text-button" onClick={() => setTries(tries + 1)}>Try again</button>
        </div>
      )}
      {!week && !error && <p className="cal-note" aria-busy="true">Loading…</p>}
      {week && model && (
        week.practices.length === 0 ? (
          <p className="cal-note">No sessions this week yet. Add them from the Calendar.</p>
        ) : (
          <>
            <div className="av-groups">
              {model.groups.map((g) => (
                <GroupCard key={g.group} group={g} practices={week.practices} selectedId={selected?.id ?? null}
                  isOpen={!closedWeek.has(g.group)} onToggle={() => toggle(closedWeek, setClosedWeek)(g.group)} onPick={setSelectedId} />
              ))}
            </div>
            <div className={wide ? "av-lower av-lower-wide" : "av-lower"}>
              <div className="av-lower-column">
                <Glance practices={week.practices} everyone={model.everyone} selectedId={selected?.id ?? null} onPick={setSelectedId}
                  countsOf={(p) => practiceCounts(week.audiences[p.id] ?? new Set(), week.responses[p.id] ?? [])}
                  audienceSize={(p) => week.audiences[p.id]?.size ?? 0} />
                {!wide && session}
                <Races week={week} />
              </div>
              {wide && session && <div className="av-lower-column">{session}</div>}
            </div>
          </>
        )
      )}
      {week && week.practices.length === 0 && <Races week={week} />}
    </section>
  );
}
