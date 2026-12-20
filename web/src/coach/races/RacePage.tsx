import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { getSupabase } from "../../lib/supabase";
import { CalIcon } from "../calendar/CalIcons";
import { links } from "../calendar/calendarLinks";
import { EventAnswers, EventStats } from "../calendar/EventAnswers";
import { RaceBoats, useEventPageData } from "../calendar/EventPage";
import { SeriesChoice } from "../calendar/SeriesChoice";
import { TakeOff } from "../calendar/TakeOff";
import { dayLabel, eventDays, parseDay } from "../rules/calendarRules";
import { announce } from "../shared/announce";
import { countText } from "../shared/display";
import { LoadError } from "../shared/LoadError";
import { useToday } from "../shared/useToday";
import { EntriesTab } from "./EntriesTab";
import { closingSoon, crewIds, raceLink, travelPlan, type RaceTab } from "./raceModel";
import { loadRaceDetail, publishRaceTravel, type RaceDetail } from "./raceService";
import { TravelTab } from "./TravelTab";

const TAB_LABEL: Record<RaceTab, string> = { who: "Who can race", boats: "Boats", entries: "Entries", travel: "Travel" };
const message = (e: unknown) => (e instanceof Error ? e.message : "");

/** Where a boat opens on the race's own page, and where crewing goes back to. */
const boatLink = (eventId: string, outing: string, boat: string | null, withIds: string[] = []) =>
  `/races/${eventId}?tab=boats&outing=${outing}&boat=${boat ?? "new"}${withIds.length > 0 ? `&with=${withIds.join(",")}` : ""}`;

/** A race's own page (decision 137): what it is, when and where, Edit and Delete race, and its tabs Who can race · Boats ·
 * Entries · Travel. Entries and Travel come with this build's database; before it has run they aren't there. An event that
 * isn't a race has Who can come only. */
export function RacePage({ clubId, eventId, client, now }: { clubId: string; eventId: string; client?: SupabaseClient; now?: Date }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [query] = useSearchParams();
  const todayText = useToday(now);
  const today = useMemo(() => parseDay(todayText) ?? new Date(), [todayText]);
  const { data, error, retry } = useEventPageData(clubId, eventId, client);
  const [detail, setDetail] = useState<RaceDetail | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [reads, setReads] = useState(0);
  const [publishing, setPublishing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const latest = useRef(0);

  const event = data?.event;
  const isRace = event?.kind === "race";
  const boatId = query.get("boat");
  const boatOuting = query.get("outing");
  const crewing = boatId !== null && boatOuting !== null;
  const asked = query.get("tab") as RaceTab | null;
  const tabs: RaceTab[] = detail?.ready ? ["who", "boats", "entries", "travel"] : ["who", "boats"];
  const tab: RaceTab = crewing || location.hash === "#boats" ? "boats" : asked && tabs.includes(asked) ? asked : "who";

  // The race's entries and travel: read when the page opens and again on each tab, so crewing done on Boats shows here.
  useEffect(() => {
    if (!isRace) return;
    const mine = ++latest.current;
    setDetailError(null);
    (async () => {
      try {
        const loaded = await loadRaceDetail(client ?? getSupabase(), clubId, eventId);
        if (mine === latest.current) setDetail(loaded);
      } catch (e) {
        if (mine === latest.current) setDetailError(message(e));
      }
    })();
  }, [clubId, eventId, client, isRace, tab, reads]);
  const reload = useCallback(() => setReads((n) => n + 1), []);

  if (!data || !event) {
    return (
      <section className="coach-page cal-sub-page ss-page">
        <Link className="pe-back" to="/races" aria-label="Back to Races">‹ Races</Link>
        <h1>Race</h1>
        {error === null ? <p className="cal-note" aria-busy="true">Loading…</p> : <LoadError what="this race" detail={error.replace(/^Couldn’t load this\.\s*/, "")} onRetry={retry} />}
      </section>
    );
  }

  const first = parseDay(event.firstDay) ?? today;
  const facts = [eventDays(event), event.place, data.squadText].filter((x): x is string => !!x);
  if (detail?.ready && tab === "entries" && detail.race.entriesCloseOn) facts.push(`Entries close ${dayLabel(parseDay(detail.race.entriesCloseOn) ?? first)}`);
  if (detail?.ready && tab === "travel") facts.push(`${crewIds(detail.boats).length} racing`);
  const closesSoon = detail?.ready && tab === "entries" && closingSoon(detail.race.entriesCloseOn, today);
  const plan = detail?.ready ? travelPlan(detail.vehicles, detail.seats, detail.boats, detail.people) : null;
  const travellers = detail ? new Set([...detail.seats.map((s) => s.userId), ...detail.vehicles.map((v) => v.driverId).filter(Boolean)]).size : 0;
  const published = detail?.race.travelPublishedAt ?? null;

  async function publish() {
    setPublishing(false);
    setBusy(true);
    setActionError(null);
    try {
      const told = await publishRaceTravel(client ?? getSupabase(), event!.id);
      announce(`Travel published. ${countText(told, "person", "people")} told.`);
      reload();
    } catch (e) {
      setActionError(`Couldn’t publish travel. ${message(e)}`.trim());
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="coach-page cal-sub-page ss-page rc-race">
      {isRace
        ? <Link className="pe-back" to="/races" aria-label="Back to Races">‹ Races</Link>
        : <Link className="pe-back" to={links.day(first)} aria-label="Back to the week">‹ Week</Link>}
      <div className="ss-head">
        <div className="ss-head-text">
          <p className="ss-kind"><CalIcon name={isRace ? "flag" : "calendar"} /> {isRace ? "Race" : "Event"}</p>
          <h1>{event.name}</h1>
          <p className="ss-facts num">
            {facts.map((f, i) => (
              <span key={f} className={closesSoon && f.startsWith("Entries close") ? "rc-warn" : undefined}>{i > 0 ? " · " : ""}{f}</span>
            ))}
          </p>
        </div>
        <div className="ss-actions">
          <Link className="cal-head-button" to={links.editEvent(event.id, first)}>Edit</Link>
          {isRace && tab === "travel" && detail?.ready && (
            <button type="button" className="cal-head-button" disabled={busy || detail.vehicles.length === 0} onClick={() => setPublishing(true)}>
              {published ? "Publish again" : "Publish travel"}
            </button>
          )}
          <TakeOff client={client} target={{ kind: isRace ? "race" : "event", id: event.id, title: event.name }} onDone={() => navigate(isRace ? "/races" : links.day(first))} />
        </div>
      </div>
      {event.note && (
        <dl className="sp-props">
          <div className="sp-prop"><dt className="sp-prop-label">Note</dt><dd className="sp-prop-value">{event.note}</dd></div>
        </dl>
      )}
      {actionError && <p className="form-error" role="alert">{actionError}</p>}
      {isRace && (
        <nav className="rp-tabs" aria-label="Race sections">
          {tabs.map((t) => <Link key={t} className="rp-tab" to={raceLink(event.id, t)} aria-current={t === tab ? "page" : undefined}>{TAB_LABEL[t]}</Link>)}
        </nav>
      )}
      {tab === "who" && (
        <>
          {event.asksAvailability && <EventStats event={event} audience={data.audience} responses={data.responses} />}
          <EventAnswers event={event} audience={data.audience} responses={data.responses} members={data.members} />
        </>
      )}
      {isRace && tab === "boats" && (
        <section id="boats" className="ev-boats">
          <RaceBoats eventId={event.id} clubId={clubId} client={client} withIds={(query.get("with") ?? "").split(",").filter(Boolean)}
            crewing={crewing ? { outing: boatOuting!, boat: boatId! } : null} back={raceLink(event.id, "boats")}
            boatLink={(outing, boat, ids) => boatLink(event.id, outing, boat, ids)} />
        </section>
      )}
      {isRace && (tab === "entries" || tab === "travel") && (
        <>
          {detailError !== null && <LoadError what={tab === "entries" ? "the entries" : "the travel"} detail={detailError} onRetry={reload} />}
          {!detail && detailError === null && <p className="cal-note" aria-busy="true">Loading…</p>}
          {detail?.ready && tab === "entries" && (
            <EntriesTab detail={detail} client={client} today={today} onChanged={reload} crewLink={(boat, outing) => boatLink(event.id, outing, boat)} />
          )}
          {detail?.ready && tab === "travel" && <TravelTab detail={detail} client={client} onChanged={reload} />}
        </>
      )}
      {publishing && plan && (
        <SeriesChoice title={published ? "Publish travel again?" : "Publish travel?"}
          message={`Each person in a vehicle sees only their own line, like “Ann’s car, leaves Uni Village 06:15”.${plan.noSeat.length > 0 ? ` ${countText(plan.noSeat.length, "rower")} in a crew still ${plan.noSeat.length === 1 ? "has" : "have"} no seat.` : ""}`}
          choices={[{ label: published ? "Publish again" : "Publish travel", summary: `${countText(travellers, "person", "people")} get an alert.`, onChoose: () => void publish() }]}
          dismissLabel="Not yet" onDismiss={() => setPublishing(false)} />
      )}
    </section>
  );
}
