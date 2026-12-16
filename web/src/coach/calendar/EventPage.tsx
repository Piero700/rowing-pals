import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useParams, useSearchParams } from "react-router-dom";
import { getSupabase } from "../../lib/supabase";
import { CrewBoatPage } from "../boats/CrewBoatPage";
import { WaterSessionPage } from "../boats/WaterSessionPage";
import { eventDays, parseDay } from "../rules/calendarRules";
import type { ClubMember, EventResponse } from "../rules/calendarTypes";
import { withWeekQuery } from "../shared/coachFilter";
import { EventAnswers, EventStats } from "./EventAnswers";
import { loadEvent, loadEventAnswers, loadMembers, loadSquads } from "./calendarService";
import { links } from "./calendarLinks";
import { useWeekLink } from "./v2/FormPanel";
import type { CalendarEvent } from "./calendarTypes";

interface Loaded {
  event: CalendarEvent;
  squadText: string;
  members: ClubMember[];
  audience: Set<string>;
  responses: EventResponse[];
}

/** A race or event as its coach sees it (EventView; decision 68): the summary with how many can race, can't and haven't
 * answered, its boats (decision 130), the three lists, and Edit. A coach who rows answers their own on /go. */
export function EventPage({ clubId, client }: { clubId: string; client?: SupabaseClient }) {
  // This class scopes the dense Calendar look to its editors and pages (decision 125).
  const { id } = useParams();
  const [query, setQuery] = useSearchParams();
  const weekOf = useWeekLink();
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  // The race's outing, once it has boats.
  const [outingId, setOutingId] = useState<string | null>(null);
  const [removals, setRemovals] = useState(0);
  // Opened by Crew boats: down to the boats as soon as they're there.
  const toBoats = useRef(useLocation().hash === "#boats");
  const boatsAt = useRef<HTMLElement>(null);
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
          event.squadIds.length === 0 ? Promise.resolve([]) : loadSquads(db, clubId), loadMembers(db, clubId), loadEventAnswers(db, clubId, id),
        ]);
        if (!current) return;
        const names = squads.filter((s) => event.squadIds.includes(s.id)).map((s) => s.name);
        const squadText = event.squadIds.length === 0 ? "Whole club" : names.length === 0 ? "Squads" : names.join(", ");
        setData({ event, squadText, members, ...answers });
        // Opened without ?day=: the Calendar beside the page moves to this event's month.
        if (!query.get("day")) setQuery((q) => {
          q.set("day", event.firstDay);
          return q;
        }, { replace: true });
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
  // A boat opens on its race's page (decision 130).
  const boatId = query.get("boat");
  const boatOuting = query.get("outing");
  const isRace = event?.kind === "race";
  const crewing = isRace && boatId !== null && boatOuting !== null;
  // A boat takes the page's full width, as on a session's page.
  const pageClass = crewing ? "coach-page cal-sub-page" : "coach-page pe-page cal-sub-page";
  const first = event ? parseDay(event.firstDay) : null;
  const back = first ?? parseDay(query.get("day") ?? "") ?? new Date();
  const detail = data && event ? [eventDays(event), event.place, data.squadText].filter(Boolean).join(" · ") : "";

  return (
    <section className={pageClass}>
      <div className="pe-head">
        <Link className="pe-back" to={weekOf(back)} aria-label="Back to the week">‹ Week</Link>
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
            {event.asksAvailability && <EventStats event={event} audience={data.audience} responses={data.responses} />}
          </div>
          {/* With a boat open, who can race is in the list beside it. */}
          {!crewing && <EventAnswers event={event} audience={data.audience} responses={data.responses} members={data.members} />}
          <div className="ev-actions">
            <Link className="ev-action" to={withWeekQuery(links.editEvent(event.id, first ?? undefined), query.toString())}>{isRace ? "Edit race" : "Edit event"}</Link>
          </div>
          {isRace && (
            <section ref={boatsAt} id="boats" className="ev-boats">
              {crewing ? (
                <CrewBoatPage key={`${boatOuting}:${boatId}`} inside clubId={clubId} client={client} withIds={(query.get("with") ?? "").split(",").filter(Boolean)}
                  mode={{ kind: "session", sessionId: boatOuting, boatId: boatId === "new" ? null : boatId }}
                  back={links.crewBoats(event.id)} boatLink={(id) => links.boatInRace(event.id, boatOuting, id)} />
              ) : (
              <WaterSessionPage key={`${event.id} ${removals}`} place="race" clubId={clubId} client={client} sessionId={outingId}
                seed={{ day: null, practiceId: null, eventId: event.id }} boatLink={(outing, boat, ids) => links.boatInRace(event.id, outing, boat, ids)} onCreated={setOutingId} onExisting={setOutingId}
                onRemoved={() => {
                  setOutingId(null);
                  setRemovals((n) => n + 1);
                }}
                onLoaded={() => {
                  if (toBoats.current) boatsAt.current?.scrollIntoView?.({ block: "start" });
                  toBoats.current = false;
                }} />
              )}
            </section>
          )}
        </>
      )}
    </section>
  );
}
