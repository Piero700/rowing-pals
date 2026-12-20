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

export interface EventPageData {
  event: CalendarEvent;
  squadText: string;
  members: ClubMember[];
  audience: Set<string>;
  responses: EventResponse[];
}

/** A race or event with who it's for and their answers, read again by `retry`. Shared by this page and the race's own page
 * (decision 137). `onLoaded` hears each read that lands. */
export function useEventPageData(clubId: string, id: string | undefined, client?: SupabaseClient, onLoaded?: (data: EventPageData) => void) {
  const [data, setData] = useState<EventPageData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const told = useRef(onLoaded);
  told.current = onLoaded;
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
        const loaded = { event, squadText, members, ...answers };
        setData(loaded);
        told.current?.(loaded);
      } catch (e) {
        if (current) setError(`Couldn’t load this. ${e instanceof Error ? e.message : ""}`.trim());
      }
    })();
    return () => {
      current = false;
    };
  }, [clubId, id, client, tries]);
  return { data, error, retry: () => setTries((n) => n + 1) };
}

/** A race's boats (decision 130): its outing's boats, or one boat open for crewing. `boatLink` and `back` say where a
 * boat opens and where crewing goes back to, so the Calendar's page and the race's own page (decision 137) both use it. */
export function RaceBoats({ eventId, clubId, client, crewing, withIds, back, boatLink, scrollOnLoad }: {
  eventId: string;
  clubId: string;
  client?: SupabaseClient;
  /** The boat open for crewing, from the address; null for the list. */
  crewing: { outing: string; boat: string } | null;
  withIds: string[];
  back: string;
  boatLink: (outing: string, boat: string | null, withIds?: string[]) => string;
  /** Called once the boats have loaded, the first time only. */
  scrollOnLoad?: () => void;
}) {
  // The race's outing, once it has boats.
  const [outingId, setOutingId] = useState<string | null>(null);
  const [removals, setRemovals] = useState(0);
  const loaded = useRef(scrollOnLoad);
  if (crewing) {
    return (
      <CrewBoatPage key={`${crewing.outing}:${crewing.boat}`} inside clubId={clubId} client={client} withIds={withIds}
        mode={{ kind: "session", sessionId: crewing.outing, boatId: crewing.boat === "new" ? null : crewing.boat }}
        back={back} boatLink={(id) => boatLink(crewing.outing, id)} />
    );
  }
  return (
    <WaterSessionPage key={`${eventId} ${removals}`} place="race" clubId={clubId} client={client} sessionId={outingId}
      seed={{ day: null, practiceId: null, eventId }} boatLink={(outing, boat, ids) => boatLink(outing, boat, ids)} onCreated={setOutingId} onExisting={setOutingId}
      onRemoved={() => {
        setOutingId(null);
        setRemovals((n) => n + 1);
      }}
      onLoaded={() => {
        loaded.current?.();
        loaded.current = undefined;
      }} />
  );
}

/** A race or event as its coach sees it (EventView; decision 68): the summary with how many can race, can't and haven't
 * answered, its boats (decision 130), the three lists, and Edit. A coach who rows answers their own on /go. */
export function EventPage({ clubId, client }: { clubId: string; client?: SupabaseClient }) {
  // This class scopes the dense Calendar look to its editors and pages (decision 125).
  const { id } = useParams();
  const [query, setQuery] = useSearchParams();
  const weekOf = useWeekLink();
  // Opened by Crew boats: down to the boats as soon as they're there.
  const toBoats = useRef(useLocation().hash === "#boats");
  const boatsAt = useRef<HTMLElement>(null);
  const { data, error, retry } = useEventPageData(clubId, id, client, (loaded) => {
    // Opened without ?day=: the Calendar beside the page moves to this event's month.
    if (!query.get("day")) setQuery((q) => {
      q.set("day", loaded.event.firstDay);
      return q;
    }, { replace: true });
  });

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
          <button type="button" className="pe-text-button" onClick={retry}>Try again</button>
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
              <RaceBoats eventId={event.id} clubId={clubId} client={client} withIds={(query.get("with") ?? "").split(",").filter(Boolean)}
                crewing={crewing ? { outing: boatOuting!, boat: boatId! } : null} back={links.crewBoats(event.id)}
                boatLink={(outing, boat, ids) => links.boatInRace(event.id, outing, boat, ids)}
                scrollOnLoad={() => {
                  if (toBoats.current) boatsAt.current?.scrollIntoView?.({ block: "start" });
                  toBoats.current = false;
                }} />
            </section>
          )}
        </>
      )}
    </section>
  );
}
