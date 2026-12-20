// Port of CoachBoatsView and CoachBoatsViewModel (decisions 67, 70, 130): the coach's Boats. Outings: today's and upcoming
// ones, each with its boats on their side and whether they've been published, and who can come but isn't in a boat yet; a
// boat opens in its outing. Saved crews: the ones the club puts out again and again, with the open one beside the list on
// a laptop; on a narrow window the open one takes over.
import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Link, matchPath, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { getSupabase } from "../../lib/supabase";
import { loadMembers, practicesBetween } from "../calendar/calendarService";
import { links } from "../calendar/calendarLinks";
import { CalIcon } from "../calendar/CalIcons";
import { SeriesChoice } from "../calendar/SeriesChoice";
import { addDays, parseDay } from "../rules/calendarRules";
import type { ClubMember, Practice, WaterSession } from "../rules/calendarTypes";
import { SplitView } from "../shell/SplitView";
import { useWide } from "../shell/useWide";
import { Breadcrumb } from "../shared/Breadcrumb";
import { BoatTile } from "./BoatTile";
import {
  availabilityOf, boatsOfSessions, deleteSavedBoat, deleteSessionBoat, savedBoats as readSavedBoats, sessionsFrom,
} from "./boatService";
import type { SavedBoatRecord, SessionBoat } from "./boatService";
import { OUTINGS_AHEAD_DAYS, sessionsSummary, splitSessions, unplannedOutings, unseatedFor, whenOf } from "./boatsModel";
import { boatTitle } from "../rules/boatRules";
import { publishState } from "./waterSessionModel";
import { CrewBoatPage } from "./CrewBoatPage";
import { OutingAddress } from "./OutingAddress";
import { WaterSessionPage } from "./WaterSessionPage";
import { FleetView } from "../fleet/FleetView";
import type { FleetEditing } from "../fleet/FleetView";
import { fleetLink, outFlag } from "../fleet/fleetRules";
import { loadFleet } from "../fleet/fleetService";
import type { FleetData } from "../fleet/fleetService";

type Tab = "sessions" | "saved" | "fleet";
const TABS: { id: Tab; label: string }[] = [{ id: "sessions", label: "Outings" }, { id: "saved", label: "Saved crews" }];

interface Loaded {
  sessions: WaterSession[];
  boats: Map<string, SessionBoat[]>;
  saved: SavedBoatRecord[];
  names: Map<string, string>;
  /** Who can come to each session but is in no boat yet, by session id; a session with nobody has no entry. */
  unseated: Map<string, ClubMember[]>;
  /** The Calendar's outings in the next two weeks with no boats planned yet. */
  unplanned: Practice[];
}

type Open =
  | { kind: "none" }
  | { kind: "session"; id: string }
  | { kind: "new" }
  | { kind: "boat"; sessionId: string; boatId: string }
  | { kind: "saved"; id: string }
  | { kind: "fleet"; itemId: string | null };

function openFor(pathname: string): Open | null {
  if (pathname === "/boats" || pathname === "/boats/") return { kind: "none" };
  if (matchPath("/boats/new", pathname)) return { kind: "new" };
  if (pathname === "/boats/fleet" || pathname === "/boats/fleet/") return { kind: "fleet", itemId: null };
  const item = matchPath("/boats/fleet/:itemId", pathname);
  if (item) return { kind: "fleet", itemId: item.params.itemId! };
  const boat = matchPath("/boats/session/:id/boat/:boatId", pathname);
  if (boat) return { kind: "boat", sessionId: boat.params.id!, boatId: boat.params.boatId! };
  const session = matchPath("/boats/session/:id", pathname);
  if (session) return { kind: "session", id: session.params.id! };
  const saved = matchPath("/boats/saved/:id", pathname);
  if (saved) return { kind: "saved", id: saved.params.id! };
  return null;
}

const message = (e: unknown) => (e instanceof Error ? e.message : "");

export function BoatsPage({ clubId, client, now }: { clubId: string; client?: SupabaseClient; now?: Date }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [query] = useSearchParams();
  const found = openFor(location.pathname);
  const wide = useWide();

  // The address holds the tab, so changing it asks first when a crew has unsaved changes.
  const tab: Tab = found?.kind === "fleet" ? "fleet" : found?.kind === "saved" || (found?.kind === "none" && query.get("tab") === "saved") ? "saved" : "sessions";
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloads, setReloads] = useState(0);
  // Counted into the crewing page's key when a boat is saved or deleted, so the next one opens fresh (even at the same address).
  const [crewEpoch, setCrewEpoch] = useState(0);
  const [asking, setAsking] = useState<{ title: string; message: string; remove: () => Promise<void> } | null>(null);
  // The club's boats and oars (decision 137): undefined while loading, null until the migration has run (the Fleet hides).
  const [fleet, setFleet] = useState<FleetData | null | undefined>(undefined);
  const [fleetError, setFleetError] = useState<string | null>(null);
  const [fleetReloads, setFleetReloads] = useState(0);
  const [fleetEditing, setFleetEditing] = useState<FleetEditing>(null);

  useEffect(() => {
    let current = true;
    (async () => {
      try {
        const loaded = await loadFleet(client ?? getSupabase(), clubId);
        if (!current) return;
        setFleet(loaded);
        setFleetError(null);
      } catch (e) {
        if (!current) return;
        setFleetError(`Couldn’t load the fleet. ${message(e)}`.trim());
        setFleet((f) => f ?? null);
      }
    })();
    return () => {
      current = false;
    };
  }, [clubId, client, fleetReloads, location.pathname]);

  // Only the latest load applies; the page keeps what it shows while a newer one is on its way.
  useEffect(() => {
    let current = true;
    (async () => {
      try {
        const supabase = client ?? getSupabase();
        const clock = now ?? new Date();
        const start = new Date(clock.getFullYear(), clock.getMonth(), clock.getDate());
        const [sessions, saved, members, coming] = await Promise.all([
          sessionsFrom(supabase, clubId, start), readSavedBoats(supabase, clubId), loadMembers(supabase, clubId),
          // Extra to the boats: if the Calendar can't be read, the planned outings still show.
          practicesBetween(supabase, clubId, start, addDays(start, OUTINGS_AHEAD_DAYS)).catch((): Practice[] => []),
        ]);
        const boatList = await boatsOfSessions(supabase, sessions.map((s) => s.id));
        const boats = new Map<string, SessionBoat[]>();
        for (const b of boatList) boats.set(b.sessionId, [...(boats.get(b.sessionId) ?? []), b]);
        // Extra to the boats: a session whose answers can't be read just says nothing about them.
        const availability = await Promise.all(sessions.map((s) => availabilityOf(supabase, s).catch(() => null)));
        if (!current) return;
        setData({
          sessions, boats, saved, names: new Map(members.map((m) => [m.id, m.displayName])),
          unseated: new Map(sessions.map((s, i) => [s.id, unseatedFor(s, availability[i], boats, members)] as const).filter(([, people]) => people.length > 0)),
          unplanned: unplannedOutings(coming, sessions),
        });
        setError(null);
      } catch (e) {
        if (current) setError(`Couldn’t load boats. ${message(e)}`.trim());
      }
    })();
    return () => {
      current = false;
    };
    // The list reads again when the open page changes (a boat crewed, a session saved), and when it says so.
  }, [clubId, client, now, location.pathname, reloads]);

  // A session made from the new form keeps the same page when the address moves to it.
  const made = useRef<{ key: string; id: string } | null>(null);
  // Counted into the new form's key once a session has been made from it, so the next New water session mounts a fresh form.
  const madeCount = useRef(0);

  const onChanged = useMemo(() => () => setReloads((n) => n + 1), []);
  const withParam = query.get("with") ?? "";
  const withIds = useMemo(() => withParam.split(",").filter((id) => id !== ""), [withParam]);
  if (found === null) return <Navigate to={links.boats} replace />;
  // Before the migration has run there is no Fleet.
  if (found.kind === "fleet" && fleet === null && fleetError === null) return <Navigate to={links.boats} replace />;
  // Planning boats for a session or a race happens on its own page now (decision 130).
  if (found.kind === "new" && query.get("practice")) return <Navigate to={links.planBoats(query.get("practice")!)} replace />;
  if (found.kind === "new" && query.get("event")) return <Navigate to={links.crewBoats(query.get("event")!)} replace />;

  const clock = now ?? new Date();
  const { today, upcoming } = splitSessions(data?.sessions ?? [], clock);
  // An outing on the Calendar with no boats yet sits among the planned ones, in time order, so it never looks missing.
  const isToday = (d: Date) => d.toDateString() === clock.toDateString();
  type Entry = { at: Date; session?: WaterSession; outing?: Practice };
  const inOrder = (sessions: WaterSession[], outings: Practice[]): Entry[] =>
    [...sessions.map((s) => ({ at: s.startsAt, session: s })), ...outings.map((o) => ({ at: o.startsAt, outing: o }))]
      .sort((a, b) => a.at.getTime() - b.at.getTime());
  const unplanned = data?.unplanned ?? [];
  const todayEntries = inOrder(today, unplanned.filter((o) => isToday(o.startsAt)));
  const upcomingEntries = inOrder(upcoming, unplanned.filter((o) => !isToday(o.startsAt)));
  const entryCard = (e: Entry) => (e.session ? sessionCard(e.session) : e.outing ? outingCard(e.outing) : null);
  // Wide, on Saved crews with none open: the first beside the list.
  const first = data?.saved[0];
  const open: Open = found.kind === "none" && wide && tab === "saved" && first ? { kind: "saved", id: first.id } : found;
  const openBoatId = open.kind === "boat" ? open.boatId : null;
  const openSavedId = open.kind === "saved" ? open.id : null;

  async function removeSessionBoat(boat: SessionBoat) {
    try {
      await deleteSessionBoat(client ?? getSupabase(), boat.id);
      if (openBoatId === boat.id) navigate(links.boats);
      onChanged();
      setError(null);
    } catch (e) {
      setError(`Couldn’t delete the boat. ${message(e)}`.trim());
    }
  }

  async function removeSavedBoat(id: string) {
    try {
      await deleteSavedBoat(client ?? getSupabase(), id);
      if (openSavedId === id) navigate(links.savedCrews);
      onChanged();
      setError(null);
    } catch (e) {
      setError(`Couldn’t delete the boat. ${message(e)}`.trim());
    }
  }

  /** An outing on the Calendar whose boats haven't been planned: the same card as one planned with no boats, opening its Boats tab. */
  function outingCard(outing: Practice) {
    return (
      <div className="bt-card" key={`outing-${outing.id}`}>
        <Link className="bt-card-head" to={links.planBoats(outing.id)}>
          <span className="bt-card-row">
            <span className="bt-when num">{whenOf(outing)}</span>
            <span className="bt-water">Water</span>
          </span>
          <span className="bt-card-title">{outing.title ?? "Outing"}</span>
        </Link>
        <p className="bt-card-empty">No boats yet. Open the outing to add them.</p>
      </div>
    );
  }

  function sessionCard(session: WaterSession) {
    const boats = data?.boats.get(session.id) ?? [];
    const unseated = data?.unseated.get(session.id) ?? [];
    return (
      <div className={`bt-card${open.kind === "session" && open.id === session.id ? " bt-card-open" : ""}`} key={session.id}>
        <Link className="bt-card-head" to={session.practiceId ? links.session(session.practiceId, "boats") : session.eventId ? links.crewBoats(session.eventId) : links.waterSession(session.id)}>
          <span className="bt-card-row">
            <span className="bt-when num">{whenOf(session)}</span>
            <span className="bt-water">Water</span>
          </span>
          <span className="bt-card-title">{session.title}</span>
          {session.meetAt && <span className="bt-card-sub">Meet at {session.meetAt}</span>}
          {session.plan && <span className="bt-card-plan">{session.plan}</span>}
        </Link>
        {boats.length === 0 ? (
          <p className="bt-card-empty">No boats yet. Open the outing to add them.</p>
        ) : (
          <div className="bt-boats">
            {boats.map((boat) => (
              <BoatTile key={boat.id} name={boat.name} setup={{ type: boat.boatType, rigging: boat.rigging, sides: boat.sides }} seats={boat.seats}
                names={data!.names} footer={{ kind: "sent", state: publishState(boat) }} colour={boat.colour} flag={outFlag(boat.fleetItemId, fleet?.items ?? null)}
                to={session.practiceId ? links.boatInSession(session.practiceId, session.id, boat.id) : session.eventId ? links.boatInRace(session.eventId, session.id, boat.id) : links.sessionBoat(session.id, boat.id)} selected={openBoatId === boat.id}
                onDelete={() => setAsking({
                  title: `Delete ${boatTitle(boat.name, boat.boatType)}?`,
                  message: "It comes out of the session, and off the Feed of everyone in it.",
                  remove: () => removeSessionBoat(boat),
                })} />
            ))}
          </div>
        )}
        {unseated.length > 0 && (
          <div className="bt-unseated">
            <h3 className="bt-card-sub num">{`Available, not in a boat yet · ${unseated.length}`}</h3>
            <div className="pe-chips bt-chips">
              {unseated.map((p) => <span key={p.id} className="bt-person">{p.displayName}</span>)}
            </div>
          </div>
        )}
      </div>
    );
  }

  const sessionsList: ReactNode = (
    <>
      {data && data.sessions.length === 0 && data.unplanned.length === 0 && (
        <p className="form-notice">No outings coming up. Press New outing to plan one and crew its boats.</p>
      )}
      {todayEntries.length > 0 && (
        <>
          <div className="bt-section"><h2 className="pe-heading">Today</h2><span className="bt-summary num">{sessionsSummary(today, data!.boats)}</span></div>
          {todayEntries.map(entryCard)}
        </>
      )}
      {upcomingEntries.length > 0 && (
        <>
          <div className="bt-section"><h2 className="pe-heading">Upcoming</h2></div>
          {upcomingEntries.map(entryCard)}
        </>
      )}
    </>
  );

  const savedList: ReactNode = (
    <>
      <p className="form-notice">Crews you put out again and again. Use one in an outing in one click, then swap anyone who can’t make it.</p>
      {data && data.saved.length === 0 ? (
        <p className="form-notice">No saved crews yet. Save one here, or press Save as crew when you crew a boat.</p>
      ) : (
        <div className="bt-card">
          <div className="bt-boats">
            {data?.saved.map((boat) => (
              <BoatTile key={boat.id} name={boat.name} setup={{ type: boat.boatType, rigging: boat.rigging, sides: boat.sides }} seats={boat.seats}
                names={data.names} footer={{ kind: "uses", count: boat.uses }} colour={boat.colour}
                to={links.savedBoat(boat.id)} selected={openSavedId === boat.id}
                onDelete={() => setAsking({
                  title: `Delete ${boatTitle(boat.name, boat.boatType)}?`,
                  message: "It comes out of Saved crews. Outings it was used in keep their boats.",
                  remove: () => removeSavedBoat(boat.id),
                })} />
            ))}
          </div>
        </div>
      )}
      <Link className="bt-button bt-button-link" to={links.savedBoat(null)}>New saved crew</Link>
    </>
  );

  // Crewing · Fleet, once the club has a fleet to show.
  const sections = fleet ? (
    <div className="cal-segment" role="group" aria-label="Boats or fleet">
      <button type="button" className="cal-segment-button" aria-pressed={tab !== "fleet"} onClick={() => tab === "fleet" && navigate(links.boats)}>Crewing</button>
      <button type="button" className="cal-segment-button" aria-pressed={tab === "fleet"} onClick={() => tab !== "fleet" && navigate(fleetLink())}>Fleet</button>
    </div>
  ) : null;

  const tabs = (
    <div className="pe-segments" role="radiogroup" aria-label="Boats">
      {TABS.map((t) => (
        <button key={t.id} type="button" role="radio" aria-checked={tab === t.id} className="pe-segment" onClick={() => t.id !== tab && navigate(t.id === "saved" ? links.savedCrews : links.boats)}>
          {t.label}
        </button>
      ))}
    </div>
  );

  const list = (
    <div className="bt-list">
      {error && (
        <div className="pe-retry">
          <p className="form-error" role="alert">{error}</p>
          <button type="button" className="pe-text-button" onClick={onChanged}>Try again</button>
        </div>
      )}
      {data === null ? (error ? null : <p className="form-notice" aria-busy="true">Loading…</p>) : tab === "sessions" ? sessionsList : savedList}
    </div>
  );

  const seed = { day: query.get("day") ? parseDay(query.get("day")!) : null, practiceId: null, eventId: null };
  const crewFinished = () => {
    setCrewEpoch((n) => n + 1);
    onChanged();
  };
  const newKey = `new-${location.search}-${madeCount.current}`;
  const created = (id: string) => {
    made.current = { key: newKey, id };
    madeCount.current += 1;
    navigate(`${links.waterSession(id)}${withIds.length > 0 ? `?with=${withIds.join(",")}` : ""}`, { replace: true });
  };

  // The open outing, boat or saved crew, for the header's breadcrumb.
  let openTitle: string | null = null;
  if (open.kind === "session") openTitle = data?.sessions.find((s) => s.id === open.id)?.title ?? null;
  else if (open.kind === "boat") openTitle = data?.boats.get(open.sessionId)?.find((b) => b.id === open.boatId)?.name ?? null;
  else if (open.kind === "saved") openTitle = data?.saved.find((b) => b.id === open.id)?.name ?? null;
  else if (open.kind === "fleet") openTitle = "Fleet";

  if (open.kind === "fleet") {
    return (
      <section className="coach-page bt-page">
        <div className="bt-head-row">
          <h1>Boats</h1>
          <Breadcrumb context={openTitle} />
          <button type="button" className="cal-pill-button d-primary" disabled={!fleet} onClick={() => setFleetEditing("new")}><CalIcon name="plus" />Add boat or oars</button>
        </div>
        {fleetError && (
          <div className="pe-retry">
            <p className="form-error" role="alert">{fleetError}</p>
            <button type="button" className="pe-text-button" onClick={() => setFleetReloads((n) => n + 1)}>Try again</button>
          </div>
        )}
        {fleet === undefined ? (
          <p className="form-notice" aria-busy="true">Loading…</p>
        ) : fleet && (
          <FleetView fleet={fleet} selectedId={open.itemId} client={client} toolbarStart={sections}
            editing={fleetEditing} onEdit={setFleetEditing} onChanged={() => setFleetReloads((n) => n + 1)} />
        )}
      </section>
    );
  }

  let detail: ReactNode = null;
  if (open.kind === "session") {
    const page = <WaterSessionPage key={made.current?.id === open.id ? made.current.key : open.id} clubId={clubId} client={client} sessionId={open.id} withIds={withIds} onChanged={onChanged} />;
    // One just made here keeps its page. Any other opens where it belongs.
    detail = made.current?.id === open.id ? page : <OutingAddress key={open.id} id={open.id} client={client}>{page}</OutingAddress>;
  } else if (open.kind === "new") {
    detail = (
      <WaterSessionPage key={newKey} clubId={clubId} client={client} sessionId={null} seed={seed} withIds={withIds}
        onChanged={onChanged} onCreated={created} onExisting={(id) => navigate(links.waterSession(id), { replace: true })} />
    );
  } else if (open.kind === "boat") {
    const page = (
      <CrewBoatPage key={`${open.sessionId}:${open.boatId}:${crewEpoch}`} onFinished={crewFinished} clubId={clubId} client={client} now={now} withIds={withIds}
        mode={{ kind: "session", sessionId: open.sessionId, boatId: open.boatId === "new" ? null : open.boatId }} />
    );
    detail = <OutingAddress key={`${open.sessionId}:${open.boatId}`} id={open.sessionId} boatId={open.boatId} client={client}>{page}</OutingAddress>;
  } else if (open.kind === "saved") {
    detail = (
      <CrewBoatPage key={`saved:${open.id}:${crewEpoch}`} onFinished={crewFinished} clubId={clubId} client={client} now={now} withIds={withIds}
        mode={{ kind: "saved", id: open.id === "new" ? null : open.id }} />
    );
  }

  return (
    <section className="coach-page bt-page">
      <div className="bt-head-row">
        <h1>Boats</h1>
        <Breadcrumb context={openTitle} />
        <Link className="cal-pill-button d-primary" to={links.newOuting(now ?? new Date())}><CalIcon name="plus" />New outing</Link>
      </div>
      {/* On a narrow window an open session or boat takes over the page, so the list's tabs go with the list. */}
      {(wide || detail === null) && <div className="bt-toolbar">{sections}{tabs}</div>}
      {asking && (
        <SeriesChoice title={asking.title} message={asking.message}
          choices={[{ label: "Delete", destructive: true, onChoose: () => { const a = asking; setAsking(null); void a.remove(); } }]}
          dismissLabel="Cancel" onDismiss={() => setAsking(null)} />
      )}
      {detail === null && tab === "sessions"
        ? <div className="bt-solo">{list}</div>
        : <SplitView list={list} detail={detail} onBack={() => navigate(tab === "saved" ? links.savedCrews : links.boats)} />}
    </section>
  );
}
