import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { GroupedCard } from "../../components/GroupedCard";
import { getSupabase } from "../../lib/supabase";
import { eventCounts, eventDays, parseDay, type Counts } from "../rules/calendarRules";
import { ROWING_SIDE_LABELS, type ClubMember } from "../rules/calendarTypes";
import { loadEvent, loadEventAnswers, loadMembers, loadSquads } from "./calendarService";
import { links } from "./calendarLinks";
import { useVersion } from "../version/VersionContext";
import type { CalendarEvent } from "./calendarTypes";

/** How many of an answer list show before "and N more" (AnswerListCard.shownAtFirst). */
const SHOWN_AT_FIRST = 8;

interface Person {
  member: ClubMember;
  /** The side they row on, or their reason in quotes; null for neither. */
  detail: string | null;
}

interface Loaded {
  event: CalendarEvent;
  squadText: string;
  counts: Counts;
  yes: Person[];
  no: Person[];
  none: Person[];
}

/** One answer's card (AnswerListCard): the title with how many, "Nobody." when empty, a row per person that opens the
 * rower, and "and N more" past eight. */
function AnswerList({ title, people }: { title: string; people: Person[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? people : people.slice(0, SHOWN_AT_FIRST);
  const hidden = people.length - shown.length;
  return (
    <section>
      <h2 className="ev-list-head"><span>{title}</span><span className="num">{people.length}</span></h2>
      {people.length === 0 ? (
        <p className="form-notice">Nobody.</p>
      ) : (
        <GroupedCard>
          {shown.map((p) => (
            <Link key={p.member.id} className="ev-person" to={links.rower(p.member.id)}>
              <span>{p.member.displayName}</span>
              {p.detail && <span className="ev-person-detail">{p.detail}</span>}
            </Link>
          ))}
          {hidden > 0 && <button type="button" className="ev-more num" onClick={() => setAll(true)}>and {hidden} more</button>}
        </GroupedCard>
      )}
    </section>
  );
}

/** A race or event as its coach sees it (EventView; decision 68): the summary with how many can race, can't and haven't
 * answered, the three lists, Crew boats for this race, and Edit. A coach who rows answers their own on /go. */
export function EventPage({ clubId, client }: { clubId: string; client?: SupabaseClient }) {
  // The New version scopes the dense Calendar look to its editors and pages by this class (decision 125).
  const pageClass = useVersion().version === "new" ? "coach-page pe-page cal-sub-page" : "coach-page pe-page";
  const { id } = useParams();
  const [query, setQuery] = useSearchParams();
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    if (!id) return;
    let current = true;
    setData(null);
    setError(null);
    (async () => {
      try {
        const db = client ?? getSupabase();
        const event = await loadEvent(db, id);
        const [squads, members, answers] = await Promise.all([
          event.squadIds.length === 0 ? Promise.resolve([]) : loadSquads(db, clubId), loadMembers(db, clubId), loadEventAnswers(db, id),
        ]);
        if (!current) return;
        const names = squads.filter((s) => event.squadIds.includes(s.id)).map((s) => s.name);
        const squadText = event.squadIds.length === 0 ? "Whole club" : names.length === 0 ? "Squads" : names.join(", ");
        const byUser = new Map<string, { canCome: boolean; reason: string | null }>();
        for (const r of answers.responses) if (!byUser.has(r.userId)) byUser.set(r.userId, r);
        const yes: Person[] = [];
        const no: Person[] = [];
        const none: Person[] = [];
        for (const member of members) {
          if (!answers.audience.has(member.id)) continue;
          const r = byUser.get(member.id);
          if (r === undefined) none.push({ member, detail: null });
          else if (r.canCome) yes.push({ member, detail: member.side ? ROWING_SIDE_LABELS[member.side] : null });
          else no.push({ member, detail: r.reason ? `“${r.reason}”` : null });
        }
        setData({ event, squadText, counts: eventCounts(answers.audience, answers.responses), yes, no, none });
        // Opened without ?day=: the Calendar beside the page moves to this event's month.
        if (!query.get("day")) setQuery({ day: event.firstDay }, { replace: true });
      } catch (e) {
        if (current) setError(`Couldn’t load this. ${e instanceof Error ? e.message : ""}`.trim());
      }
    })();
    return () => {
      current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clubId, id, client, tries]);

  const event = data?.event;
  const isRace = event?.kind === "race";
  const first = event ? parseDay(event.firstDay) : null;
  const back = first ?? parseDay(query.get("day") ?? "") ?? new Date();
  const detail = data && event ? [eventDays(event), event.place, data.squadText].filter(Boolean).join(" · ") : "";

  return (
    <section className={pageClass}>
      <div className="pe-head">
        <Link className="pe-back" to={links.day(back)} aria-label="Back to the Calendar">‹ Calendar</Link>
        <h1>{event ? (isRace ? "Race" : "Event") : ""}</h1>
      </div>
      {error && (
        <div className="cal-error-row">
          <p className="form-error" role="alert">{error}</p>
          <button type="button" className="pe-text-button" onClick={() => setTries(tries + 1)}>Try again</button>
        </div>
      )}
      {!data && !error && <p className="form-notice" aria-busy="true">Loading…</p>}
      {data && event && (
        <>
          <div className="cal-card">
            <span className="cal-pill">{isRace ? "Race" : "Event"}</span>
            <span className="cal-card-title">{event.name}</span>
            <span className="cal-card-sub num">{detail}</span>
            {event.note && <p>{event.note}</p>}
            {event.asksAvailability && (
              <div className="ev-stats">
                <span className="ev-stat"><span className="ev-stat-value num">{data.counts.available}</span><span className="ev-stat-label">{isRace ? "can race" : "can come"}</span></span>
                <span className="ev-stat"><span className="ev-stat-value num">{data.counts.cant}</span><span className="ev-stat-label">can’t</span></span>
                <span className="ev-stat"><span className="ev-stat-value num">{data.counts.noAnswer}</span><span className="ev-stat-label">no answer</span></span>
              </div>
            )}
          </div>
          {event.asksAvailability ? (
            <>
              <AnswerList title={isRace ? "Can race" : "Can come"} people={data.yes} />
              <AnswerList title={isRace ? "Can’t race" : "Can’t come"} people={data.no} />
              <AnswerList title="No answer yet" people={data.none} />
            </>
          ) : (
            <p className="form-notice">
              Rowers aren’t asked who can come to this one. Turn on “Ask who can {isRace ? "race" : "come"}” in Edit to ask them.
            </p>
          )}
          <div className="ev-actions">
            {isRace && <Link className="ev-action" to={links.crewBoats(event.id)}>Crew boats for this race</Link>}
            <Link className="ev-action" to={links.editEvent(event.id, first ?? undefined)}>{isRace ? "Edit race" : "Edit event"}</Link>
          </div>
        </>
      )}
    </section>
  );
}
