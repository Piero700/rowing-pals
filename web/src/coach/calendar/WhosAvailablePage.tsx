import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { getSupabase } from "../../lib/supabase";
import { availableGroups, weekGroups } from "../rules/availabilityRules";
import { counts as practiceCounts, dayLabel } from "../rules/calendarRules";
import type { ClubMember, Practice } from "../rules/calendarTypes";
import type { RowerGroup } from "../rules/rowerGroup";
import { useWide } from "../shell/useWide";
import { Glance, Races, SessionSection } from "./AvailabilitySections";
import { loadAvailabilityWeek, loadMembers } from "./calendarService";
import { links } from "./calendarLinks";
import type { AvailabilityWeekData } from "./calendarTypes";
import { GroupCard } from "./GroupCard";

type Which = "this" | "next";
type Loaded = { week: AvailabilityWeekData; members: ClubMember[] };

const toMap = <T,>(record: Record<string, T>): Map<string, T> => new Map(Object.entries(record));

/** Who's available (AvailabilityView; decision 123), from the Calendar's header: This week · Next week, the week's ticks
 * for each rower in four groups (open and close each), every session at a glance, the picked session's Available list
 * by group, and the races coming up. */
export function WhosAvailablePage({ clubId, client, now }: { clubId: string; client?: SupabaseClient; now?: Date }) {
  const wide = useWide();
  const [which, setWhich] = useState<Which>("next");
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

  const week = loaded?.week ?? null;
  const members = loaded?.members ?? [];
  const model = useMemo(() => {
    if (!week) return null;
    const audiences = toMap(week.audiences);
    const responses = toMap(week.responses);
    const everyone = new Set<string>();
    const answered = new Set<string>();
    for (const p of week.practices) {
      for (const u of week.audiences[p.id] ?? []) everyone.add(u);
      for (const r of week.responses[p.id] ?? []) if (r.answer !== null) answered.add(r.userId);
    }
    const answeredCount = [...everyone].filter((u) => answered.has(u)).length;
    return { audiences, responses, everyone: everyone.size, answeredCount, groups: weekGroups(members, week.practices, audiences, responses) };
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

  const session = selected && model && (
    <SessionSection practice={selected} closed={closedList} onToggle={toggle(closedList, setClosedList)}
      groups={availableGroups(selected, members, model.audiences.get(selected.id) ?? new Set(), model.responses.get(selected.id) ?? [])} />
  );

  let caption = "";
  if (week && model) {
    const range = `${dayLabel(week.days[0])} – ${dayLabel(week.days[6])}`;
    caption = week.practices.length === 0 ? range
      : `${range} · ${model.answeredCount} of ${model.everyone} rower${model.everyone === 1 ? "" : "s"} have answered · All squads`;
  }

  return (
    <section className="coach-page av-page">
      <div className="cal-head">
        <h1>Who’s available</h1>
        <div className="cal-head-actions">
          <Link className="cal-head-button" to={links.shareWeek}>Share week</Link>
          <Link className="cal-head-button" to="/calendar">Calendar</Link>
        </div>
      </div>
      <div className="av-weeks" role="group" aria-label="Week">
        <button type="button" className="pe-chip" aria-pressed={which === "this"} onClick={() => setWhich("this")}>This week</button>
        <button type="button" className="pe-chip" aria-pressed={which === "next"} onClick={() => setWhich("next")}>Next week</button>
      </div>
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
          <p className="cal-note">No practices this week yet. Add them from the Calendar.</p>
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
