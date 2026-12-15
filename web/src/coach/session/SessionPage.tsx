// One page per session (decision 130): what it is, when, who for and where, with Edit and Cancel, and its tabs: Who's
// coming, Boats, Register, Results and Notes. An erg session that doesn't ask rowers has Results and Notes.
import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { getSupabase } from "../../lib/supabase";
import { boatsOfSessions } from "../boats/boatService";
import { CrewBoatPage } from "../boats/CrewBoatPage";
import { WaterSessionPage } from "../boats/WaterSessionPage";
import { CalIcon } from "../calendar/CalIcons";
import { links } from "../calendar/calendarLinks";
import { cancelPractice, lastInSeries, loadMembers, loadSquads } from "../calendar/calendarService";
import { changeNotifySummary, seriesDates } from "../calendar/notifySummary";
import { MoveDialog } from "../calendar/plan/MoveDialog";
import type { MoveTarget } from "../calendar/plan/moveRules";
import { usePlanning } from "../calendar/plan/usePlanning";
import { RegisterTab } from "../calendar/RegisterTab";
import { SeriesChoice } from "../calendar/SeriesChoice";
import { LOOK } from "../calendar/v2/sessionLook";
import { useNeedsYou } from "../needs/NeedsYouContext";
import { addDays, dayLabel, parseDay, time } from "../rules/calendarRules";
import type { CoachWorkout } from "../rules/calendarTypes";
import { startOfDay } from "../rules/dates";
import { summary } from "../rules/planRules";
import { workoutStart } from "../rules/practiceFold";
import { GROUP_NAMES, rowerGroupOf } from "../rules/rowerGroup";
import { audienceText, whenText } from "../rules/workoutRules";
import { announce } from "../shared/announce";
import { LoadError } from "../shared/LoadError";
import { ResultsTab } from "../workouts/ResultsTab";
import { deleteWorkout, loadWorkout } from "../workouts/workoutService";
import { ComingTab } from "./ComingTab";
import { toPeople, type Person } from "./mentions";
import { NotesTab } from "./NotesTab";
import { TAB_LABEL, lookOfSession, openingTab, ownErg, registerOpen, tabsFor, type SessionData, type SessionTab } from "./sessionModel";
import { loadSession } from "./sessionService";

const message = (e: unknown) => (e instanceof Error ? e.message : "");

/** The moment, moving on by itself: Change stops when the session starts, with the page left open. */
const TICK_MS = 30_000;
function useNow(fixed?: Date): Date {
  const [now, setNow] = useState(() => fixed ?? new Date());
  useEffect(() => {
    if (fixed) return;
    const timer = setInterval(() => setNow(new Date()), TICK_MS);
    return () => clearInterval(timer);
  }, [fixed]);
  return now;
}

interface FrameProps {
  look: keyof typeof LOOK;
  title: string;
  /** Day, time, who for, where. */
  facts: string[];
  day: Date | null;
  cancelled?: boolean;
  details?: [string, string | null | undefined][];
  actions: ReactNode;
  tabs: SessionTab[];
  tab: SessionTab;
  to: (tab: SessionTab) => string;
  error: string | null;
  children: ReactNode;
}

function Frame({ look, title, facts, day, cancelled = false, details = [], actions, tabs, tab, to, error, children }: FrameProps) {
  const shown = details.filter((d): d is [string, string] => !!d[1]);
  return (
    <section className="coach-page cal-sub-page ss-page">
      <Link className="pe-back" to={day ? links.day(day) : "/"} aria-label="Back to the week">‹ Week</Link>
      <div className="ss-head">
        <div className="ss-head-text">
          <p className="ss-kind"><CalIcon name={LOOK[look].icon} /> {LOOK[look].name}{cancelled && <span className="ss-cancelled"> · Cancelled</span>}</p>
          <h1>{title}</h1>
          <p className="ss-facts num">{facts.join(" · ")}</p>
        </div>
        <div className="ss-actions">{actions}</div>
      </div>
      {shown.length > 0 && (
        <dl className="sp-props">
          {shown.map(([name, value]) => (
            <div key={name} className="sp-prop"><dt className="sp-prop-label">{name}</dt><dd className="sp-prop-value num">{value}</dd></div>
          ))}
        </dl>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
      <nav className="rp-tabs" aria-label="Session sections">
        {tabs.map((t) => <Link key={t} className="rp-tab" to={to(t)} aria-current={t === tab ? "page" : undefined}>{TAB_LABEL[t]}</Link>)}
      </nav>
      {children}
    </section>
  );
}

interface PageProps {
  clubId: string;
  clubName: string | null;
  client?: SupabaseClient;
  now?: Date;
}

/** The session before it has loaded, or when it can't be. */
function Waiting({ error, onRetry }: { error: string | null; onRetry: () => void }) {
  return (
    <section className="coach-page cal-sub-page ss-page">
      <Link className="pe-back" to="/" aria-label="Back to the week">‹ Week</Link>
      <h1>Session</h1>
      {error === null ? <p className="cal-note" aria-busy="true">Loading…</p> : <LoadError what="this session" detail={error} onRetry={onRetry} />}
    </section>
  );
}

const DELETE_ERG = "It disappears for everyone it was set for, and its scores and notes go with it. Test times already saved stay. Posts already linked to it stay, unlinked.";

export function SessionPage({ practiceId, clubId, clubName, client, now: fixedNow }: PageProps & { practiceId: string }) {
  const navigate = useNavigate();
  const [query] = useSearchParams();
  const now = useNow(fixedNow);
  const { team, refresh } = useNeedsYou();
  const [data, setData] = useState<SessionData | null>(null);
  const [opening, setOpening] = useState<SessionTab>("coming");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reads, setReads] = useState(0);
  const opened = useRef(false);
  const [asking, setAsking] = useState<{ later: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const planning = usePlanning(client);
  const [moving, setMoving] = useState<MoveTarget | null>(null);
  const [moves, setMoves] = useState(0);

  // Only the latest read applies; what is on the page stays while a newer one is on its way.
  useEffect(() => {
    let current = true;
    loadSession(client ?? getSupabase(), practiceId).then(
      (loaded) => {
        if (!current) return;
        // Chosen once: the page doesn't change tab under the coach when the session starts.
        if (!opened.current) setOpening(openingTab(loaded.practice, fixedNow ?? new Date()));
        opened.current = true;
        setData(loaded);
        setLoadError(null);
      },
      (e) => current && setLoadError(message(e)),
    );
    return () => {
      current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, practiceId, reads]);

  const changed = useCallback(() => {
    setReads((n) => n + 1);
    refresh();
  }, [refresh]);
  const rowers = useRowers(data?.members, team.myId);

  if (!data) return <Waiting error={loadError} onRetry={() => setReads((n) => n + 1)} />;

  const { practice, waters, ergs } = data;
  const look = lookOfSession(practice);
  const own = ownErg(data);
  const asked = query.get("tab");
  const tabs = tabsFor(data, asked);
  const tab = tabs.find((t) => t === asked) ?? (tabs.includes(opening) ? opening : tabs[0]);
  const title = practice.title ?? LOOK[look].name;
  const withIds = (query.get("with") ?? "").split(",").filter(Boolean);
  // A boat opens on its outing's tab (decision 130). A new one's outing may have been made a moment ago.
  const boatId = query.get("boat");
  const outingId = query.get("outing") ?? waters[0]?.id ?? null;
  const rowerCount = data.audience.size;

  async function ask() {
    setError(null);
    if (own || !practice.seriesId) {
      setAsking({ later: 0 });
      return;
    }
    try {
      const last = await lastInSeries(client ?? getSupabase(), practice.seriesId);
      setAsking({ later: last ? seriesDates(practice.startsAt, last.startsAt).length - 1 : 0 });
    } catch (e) {
      setError(`Couldn’t read the rest of the series. ${message(e)}`.trim());
    }
  }

  // Once it has started it stays; one with a register the database refuses.
  // Not with a boat open: its crew may not be saved yet, and who is available changes with the day.
  const canMove = planning && !practice.cancelled && practice.startsAt > now && !(tab === "boats" && boatId);
  async function askMove() {
    setError(null);
    try {
      const boats = waters.length === 0 ? [] : await boatsOfSessions(client ?? getSupabase(), waters.map((w) => w.id));
      setMoving({
        id: practice.id, kind: "practice", title, day: startOfDay(practice.startsAt), start: practice.startsAt, seriesId: practice.seriesId,
        answered: data!.responses.filter((r) => r.answer !== null && data!.audience.has(r.userId)).length, rowers: rowerCount,
        publishedBoats: boats.filter((b) => b.sentAt !== null).length,
      });
    } catch (e) {
      setError(`Couldn’t read its boats. ${message(e)}`.trim());
    }
  }
  const moved = (day: Date) => {
    setMoving(null);
    setMoves((n) => n + 1);
    announce(`${title} moved to ${dayLabel(day)}.`);
    changed();
  };

  async function takeOff(restOfSeries: boolean) {
    setAsking(null);
    setBusy(true);
    setError(null);
    try {
      const db = client ?? getSupabase();
      if (own) await deleteWorkout(db, own.id);
      else await cancelPractice(db, practice.id, restOfSeries);
      announce(own ? "Erg session deleted." : "Session cancelled.");
      refresh();
      navigate(links.day(practice.startsAt));
    } catch (e) {
      setError(`Couldn’t ${own ? "delete" : "cancel"} the session. ${message(e)}`.trim());
      setBusy(false);
    }
  }

  return (
    <Frame look={look} title={title} day={practice.startsAt} cancelled={practice.cancelled} error={error ?? (loadError && `Couldn’t load the latest. ${loadError}`)}
      facts={[dayLabel(practice.startsAt), `${time(practice.startsAt)}–${time(practice.endsAt)}`, data.squadText, ...(practice.place ? [practice.place] : [])]}
      details={[["Meet at", waters[0]?.meetAt], ["Plan", summary(practice) ?? waters[0]?.plan]]}
      tabs={tabs} tab={tab} to={(t) => links.session(practice.id, t)}
      actions={!practice.cancelled && (
        <>
          <Link className="cal-head-button" to={own ? links.editWorkout(own.id) : links.editSession(practice.id, practice.startsAt)}>Edit</Link>
          {canMove && <button type="button" className="cal-head-button" disabled={busy} onClick={() => void askMove()}>Move to…</button>}
          <button type="button" className="cal-head-button ss-danger" disabled={busy} onClick={() => void ask()}>{own ? "Delete" : "Cancel session"}</button>
        </>
      )}>
      {tab === "coming" && (
        <ComingTab data={data} now={now} myId={team.myId} people={team.people} hasBoats={tabs.includes("boats")} client={client}
          onChanged={(change) => {
            setData((d) => d && change(d));
            refresh();
          }} />
      )}
      {tab === "boats" && boatId && outingId && (
        <CrewBoatPage key={`${outingId}:${boatId}`} inside clubId={clubId} client={client} now={fixedNow} withIds={withIds}
          mode={{ kind: "session", sessionId: outingId, boatId: boatId === "new" ? null : boatId }}
          back={links.session(practice.id, "boats")} boatLink={(id) => links.boatInSession(practice.id, outingId, id)} onFinished={changed} />
      )}
      {tab === "boats" && !(boatId && outingId) && (waters.length > 0 ? waters : [null]).map((w, i) => (
        // The first keeps its place when adding a boat makes the outing. A move reads them all again, for the new day.
        <div key={`${i === 0 ? "first" : w!.id}:${moves}`} className="ss-boats-of">
          {waters.length > 1 && <h2 className="pe-heading">{w!.title}</h2>}
          <WaterSessionPage place="session" clubId={clubId} client={client} sessionId={w?.id ?? null} withIds={withIds}
            seed={{ day: null, practiceId: practice.id, eventId: null }} onChanged={changed} onExisting={changed}
            boatLink={(outing, boat, ids) => links.boatInSession(practice.id, outing, boat, ids)} />
        </div>
      ))}
      {tab === "register" && (registerOpen(practice, now)
        ? <RegisterTab practiceId={practice.id} client={client} onSaved={refresh} />
        : <p className="cal-note num">The register opens on the day: {dayLabel(practice.startsAt)}.</p>)}
      {tab === "results" && <Results practiceId={practice.id} ergs={ergs} own={own} clubId={clubId} clubName={clubName} client={client} now={fixedNow} />}
      {tab === "notes" && (
        <NotesTab source={{ practiceId: practice.id, workoutId: own?.id ?? null }} rowers={rowers} myId={team.myId} canManage={team.canManage} people={team.people} client={client} />
      )}
      {moving && <MoveDialog target={moving} now={fixedNow} client={client} onMoved={moved} onClose={() => setMoving(null)} />}
      {asking && (own ? (
        <SeriesChoice title={`Delete ${own.title}?`} message={now < practice.startsAt ? `${DELETE_ERG} Anyone who answered is told it’s off.` : DELETE_ERG}
          choices={[{ label: "Delete", destructive: true, onChoose: () => void takeOff(false) }]} dismissLabel="Keep it" onDismiss={() => setAsking(null)} />
      ) : (
        <SeriesChoice title="Cancel this session?"
          message={[
            "It comes off the calendar.",
            waters.length > 0 ? "The boats planned for it go too. Saved crews stay." : null,
            ergs.length > 0 ? "The erg session in it stays set." : null,
          ].filter(Boolean).join(" ")}
          choices={[
            { label: asking.later > 0 ? "This session only" : "Cancel session", destructive: true, onChoose: () => void takeOff(false),
              summary: changeNotifySummary({ action: "cancel", practices: 1, rowers: rowerCount, remind: true }) },
            ...(asking.later > 0 ? [{ label: "This and the rest of the series", destructive: true, onChoose: () => void takeOff(true),
              summary: changeNotifySummary({ action: "cancel", practices: asking.later + 1, rowers: rowerCount, remind: true }) }] : []),
          ]}
          dismissLabel="Keep it" onDismiss={() => setAsking(null)} />
      ))}
    </Frame>
  );
}

/** The results of the erg session in it; with more than one, a choice between them, kept in the address so that leaving one
 * with a score half typed asks first. */
function Results({ practiceId, ergs, own, ...rest }: { practiceId: string; ergs: CoachWorkout[]; own: CoachWorkout | null; clubId: string; clubName: string | null; client?: SupabaseClient; now?: Date }) {
  const [query] = useSearchParams();
  const shown = ergs.find((w) => w.id === query.get("erg")) ?? ergs[0];
  return (
    <>
      {ergs.length > 1 && (
        <nav className="cmp-period ss-ergs" aria-label="Erg session">
          {ergs.map((w) => <Link key={w.id} className="cmp-seg" aria-current={w.id === shown.id ? "page" : undefined} to={`${links.session(practiceId, "results")}&erg=${w.id}`}>{w.title}</Link>)}
        </nav>
      )}
      <ResultsTab key={shown.id} workoutId={shown.id} named={shown.id !== own?.id} {...rest} />
    </>
  );
}

/** Everyone a note can be about: the club's rowers without the coach themself. */
function useRowers(members: SessionData["members"] | undefined, myId: string): Person[] {
  return useMemo(() => toPeople((members ?? []).filter((m) => m.id !== myId).map((m) => ({ id: m.id, name: m.displayName, group: GROUP_NAMES[rowerGroupOf(m)].toLowerCase() }))), [members, myId]);
}

/** An erg session that doesn't ask rowers. One that does opens as the session it asks for. */
export function ErgSessionPage({ workoutId, clubId, clubName, client, now }: PageProps & { workoutId: string }) {
  const navigate = useNavigate();
  const [query] = useSearchParams();
  const { team, refresh } = useNeedsYou();
  const [data, setData] = useState<{ workout: CoachWorkout; who: string; members: SessionData["members"] } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const planning = usePlanning(client);
  const [moving, setMoving] = useState<MoveTarget | null>(null);

  useEffect(() => {
    let current = true;
    setLoadError(null);
    (async () => {
      try {
        const db = client ?? getSupabase();
        const [workout, squads, members] = await Promise.all([loadWorkout(db, workoutId), loadSquads(db, clubId), loadMembers(db, clubId)]);
        if (!current) return;
        const who = audienceText(workout, Object.fromEntries(squads.map((s) => [s.id, s.name])), Object.fromEntries(members.map((m) => [m.id, m.displayName])));
        setData({ workout, who, members });
      } catch (e) {
        if (current) setLoadError(message(e));
      }
    })();
    return () => {
      current = false;
    };
  }, [client, clubId, workoutId, tries]);
  const rowers = useRowers(data?.members, team.myId);

  if (!data) return <Waiting error={loadError} onRetry={() => setTries(tries + 1)} />;
  const { workout } = data;
  const asked = query.get("tab");
  if (workout.practiceId) return <Navigate to={links.session(workout.practiceId, asked === "results" || asked === "notes" ? asked : undefined)} replace />;
  const tab: SessionTab = asked === "notes" ? "notes" : "results";
  const day = parseDay(workout.workoutDate);

  const start = workoutStart(workout);
  const canMove = planning && day !== null && (start ?? addDays(day, 1)) > (now ?? new Date());

  async function remove() {
    setAsking(false);
    setBusy(true);
    setError(null);
    try {
      await deleteWorkout(client ?? getSupabase(), workout.id);
      announce("Erg session deleted.");
      refresh();
      navigate(links.workouts);
    } catch (e) {
      setError(`Couldn’t delete the erg session. ${message(e)}`.trim());
      setBusy(false);
    }
  }

  return (
    <Frame look="erg" title={workout.title} day={day} facts={[whenText(workout), data.who]} error={error} tabs={["results", "notes"]} tab={tab}
      to={(t) => `${links.ergSession(workout.id)}?tab=${t}`}
      actions={(
        <>
          <Link className="cal-head-button" to={links.editWorkout(workout.id)}>Edit</Link>
          {canMove && (
            <button type="button" className="cal-head-button" disabled={busy}
              onClick={() => setMoving({ id: workout.id, kind: "workout", title: workout.title, day: day!, start, seriesId: null, answered: 0, publishedBoats: 0, rowers: 0 })}>Move to…</button>
          )}
          <button type="button" className="cal-head-button ss-danger" disabled={busy} onClick={() => setAsking(true)}>Delete</button>
        </>
      )}>
      {tab === "results"
        ? <ResultsTab workoutId={workout.id} clubId={clubId} clubName={clubName} client={client} now={now} />
        : <NotesTab source={{ practiceId: null, workoutId: workout.id }} rowers={rowers} myId={team.myId} canManage={team.canManage} people={team.people} client={client} />}
      {moving && (
        <MoveDialog target={moving} now={now} client={client} onClose={() => setMoving(null)} onMoved={(to) => {
          setMoving(null);
          announce(`${workout.title} moved to ${dayLabel(to)}.`);
          refresh();
          setTries((n) => n + 1);
        }} />
      )}
      {asking && (
        <SeriesChoice title={`Delete ${workout.title}?`} message={DELETE_ERG}
          choices={[{ label: "Delete", destructive: true, onChoose: () => void remove() }]} dismissLabel="Keep it" onDismiss={() => setAsking(false)} />
      )}
    </Frame>
  );
}
