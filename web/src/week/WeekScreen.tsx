import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getSupabase } from "../lib/supabase";
import { isSessionExpired } from "../setup/sessionExpired";
import { Announcements } from "./Announcements";
import { buildWeek, type EventAnswer, type PracticeAnswer, type WeekData } from "./buildWeek";
import { ComingUp } from "./ComingUp";
import { DayCard } from "./DayCard";
import { type Pending, WAITING, withPending } from "./pending";
import { isOffline, saveErrorMessage } from "./saveErrorMessage";
import { WeekSkeleton } from "./WeekSkeleton";
import { checkIn, load, MovedError, respond, respondEvent } from "./weekService";
import { answerSignup, saysPaid } from "../go/feeService";
import { ToDoCard } from "../go/ToDoCard";
import { WaterFlag } from "../go/WaterFlag";
import { loadWeekExtras, type WeekExtras } from "../go/weekExtras";
import { YourClubCard } from "../go/YourClubCard";
import { GoTour } from "../tour/GoTour";

type Which = "this" | "next";

/** Your week: Available / Can't for practices, Can you race? for races, check-in on the day. */
export function WeekScreen({
  isCoach,
  clubName = null,
  onAccount,
  onSessionExpired,
}: {
  isCoach: boolean;
  clubName?: string | null;
  onAccount?: () => void;
  /** The saved session is dead: Home signs out locally and goes to sign in. */
  onSessionExpired?: () => void;
}) {
  const [which, setWhich] = useState<Which>("this");
  const [data, setData] = useState<WeekData | null>(null);
  const [failed, setFailed] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState<Record<string, Pending>>({});
  const [moved, setMoved] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());
  // Decision 137: the water flag, To do and Your club. They never stop the week, and hide where the database has none.
  const [extras, setExtras] = useState<WeekExtras | null>(null);
  const [extrasBusy, setExtrasBusy] = useState<string | null>(null);
  const [extrasErrors, setExtrasErrors] = useState<Record<string, string>>({});
  const [extrasNotice, setExtrasNotice] = useState<string | null>(null);
  const extrasTicket = useRef(0);
  // The first read of the extras has come back, or failed: the tour waits for it, so it knows about To do and Your club.
  const [extrasSettled, setExtrasSettled] = useState(false);
  const refreshExtras = useCallback(async () => {
    const ticket = ++extrasTicket.current;
    try {
      const next = await loadWeekExtras(getSupabase());
      if (ticket === extrasTicket.current) setExtras(next);
    } catch {
      /* the week shows without them */
    } finally {
      setExtrasSettled(true);
    }
  }, []);
  useEffect(() => {
    void refreshExtras();
  }, [refreshExtras]);
  const runExtra = async (feeId: string, action: () => Promise<void>, done: string | null): Promise<boolean> => {
    setExtrasBusy(feeId);
    setExtrasNotice(null);
    setExtrasErrors((e) => {
      const { [feeId]: _drop, ...rest } = e;
      return rest;
    });
    try {
      await action();
      setExtrasNotice(done);
      await refreshExtras();
      return true;
    } catch (err) {
      if (isSessionExpired(err) && onSessionExpired) {
        onSessionExpired();
        return false;
      }
      setExtrasErrors((e) => ({ ...e, [feeId]: saveErrorMessage(err) }));
      return false;
    } finally {
      setExtrasBusy(null);
    }
  };
  const toDoActions = {
    busyId: extrasBusy,
    errors: extrasErrors,
    onSaysPaid: (feeId: string, how: string) =>
      runExtra(feeId, () => saysPaid(getSupabase(), feeId, how), "Thanks. Your treasurer will check it and mark it paid."),
    onAnswer: (feeId: string, yes: boolean) =>
      runExtra(feeId, () => answerSignup(getSupabase(), feeId, yes), yes ? "You’re signed up. Pay when you’re ready: it’s on your To do." : null),
  };
  const raceLinks = extras?.available ?? false;

  // Each load gets a number; a slow earlier load that finishes after a tab switch is ignored.
  const latest = useRef(0);
  const refresh = useCallback(
    async (w: Which) => {
      const ticket = ++latest.current;
      try {
        const week = await load(getSupabase(), w);
        if (ticket !== latest.current) return;
        setData(week);
        setFailed(false);
      } catch (err) {
        if (ticket !== latest.current) return;
        if (isSessionExpired(err) && onSessionExpired) {
          onSessionExpired();
          return;
        }
        setFailed(true);
      }
    },
    [onSessionExpired],
  );

  // A save that ends after a change of week reads the week now on show.
  const onShow = useRef(which);
  onShow.current = which;

  useEffect(() => {
    setData(null);
    setErrors({});
    void refresh(which);
  }, [which, refresh]);

  // Check-in opens and closes on the clock, so keep "now" fresh.
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(t);
  }, []);

  const shown = useMemo(() => (data ? withPending(data, pending) : null), [data, pending]);
  const days = useMemo(() => (shown ? buildWeek(shown, now) : []), [shown, now]);

  const drop = (id: string) =>
    setPending((p) => {
      const { [id]: _sent, ...rest } = p;
      return rest;
    });

  const run = async (id: string, action: () => Promise<void>, keep?: Pending): Promise<boolean> => {
    setBusyId(id);
    setErrors((e) => {
      const { [id]: _drop, ...rest } = e;
      return rest;
    });
    try {
      await action();
      drop(id);
      await refresh(onShow.current);
      return true;
    } catch (err) {
      if (isSessionExpired(err) && onSessionExpired) {
        onSessionExpired();
        return false;
      }
      if (keep && isOffline(err)) {
        setPending((p) => ({ ...p, [id]: keep }));
        return true;
      }
      drop(id);
      if (err instanceof MovedError) {
        setMoved("A session has changed since you answered, so your answer wasn’t saved. If it has moved, answer again on its new day.");
        await refresh(onShow.current);
        return false;
      }
      setErrors((e) => ({ ...e, [id]: saveErrorMessage(err) }));
      return false;
    } finally {
      setBusyId(null);
    }
  };

  const send = (id: string, p: Pending) =>
    run(id, () => (p.kind === "practice" ? respond(getSupabase(), id, p.answer, p.reason, p.startsAt) : respondEvent(getSupabase(), id, p.answer, p.reason)), p);
  const onPractice = (id: string, answer: PracticeAnswer | null, reason?: string) => {
    setMoved(null);
    const seen = pending[id]?.kind === "practice" ? (pending[id] as Extract<Pending, { kind: "practice" }>).startsAt : data?.practices.find((p) => p.id === id)?.startsAt;
    return seen ? send(id, { kind: "practice", answer, reason, startsAt: seen }) : Promise.resolve(false);
  };
  const onEvent = (id: string, answer: EventAnswer | null, reason?: string) => {
    setMoved(null);
    return send(id, { kind: "event", answer, reason });
  };

  // Back online: send what was kept, one at a time. The listener is set once and reads the latest answers through the ref.
  const resend = useRef<() => Promise<void>>(async () => {});
  resend.current = async () => {
    for (const [id, p] of Object.entries(pending)) await send(id, p);
  };
  useEffect(() => {
    const back = () => void resend.current();
    window.addEventListener("online", back);
    return () => window.removeEventListener("online", back);
  }, []);
  const messages = { ...errors, ...Object.fromEntries(Object.keys(pending).map((id) => [id, WAITING])) };

  const onCheckIn = (id: string) => run(id, () => checkIn(getSupabase(), id));

  return (
    <main className="form-page">
      <header className="go-header">
        <h1>Your week</h1>
        {clubName && <span className="go-club">{clubName}</span>}
        <span className="go-header-grow" />
        {isCoach && (
          // A plain link, not a router link: /coach is a separate build of this site, so the browser loads it afresh.
          <a className="go-quiet" href="/coach/">
            Coach tools
          </a>
        )}
        {onAccount && (
          <button className="go-quiet" type="button" onClick={onAccount}>
            Account
          </button>
        )}
      </header>
      {extras?.water && <WaterFlag water={extras.water} />}
      {extras && <ToDoCard items={extras.toDo} notice={extrasNotice} actions={toDoActions} />}
      <div className="week-tabs" role="tablist">
        {(["this", "next"] as const).map((w) => (
          <button
            key={w}
            className={`week-tab${which === w ? " week-tab-on" : ""}`}
            type="button"
            role="tab"
            aria-selected={which === w}
            onClick={() => setWhich(w)}
          >
            {w === "this" ? "This week" : "Next week"}
          </button>
        ))}
      </div>
      {failed ? (
        <>
          <p className="form-error">Couldn’t load your week. Check your connection and try again.</p>
          <button className="form-link" type="button" onClick={() => void refresh(which)}>Try again</button>
        </>
      ) : !shown ? (
        <div aria-busy="true"><WeekSkeleton /></div>
      ) : (
        <>
          {moved && <p className="form-error" role="alert">{moved}</p>}
          <Announcements notices={shown.announcements ?? []} now={now} />
          {days.length === 0 && <p className="form-notice">Nothing scheduled.</p>}
          {days.map((d) => (
            <DayCard
              key={d.day}
              heading={d.heading}
              items={d.items}
              now={now}
              notes={shown.keepsNotes ?? false}
              raceLinks={raceLinks}
              errors={messages}
              busyId={busyId}
              onPractice={onPractice}
              onCheckIn={onCheckIn}
              onEvent={onEvent}
            />
          ))}
          <ComingUp data={shown} errors={messages} busyId={busyId} onEvent={onEvent} raceLinks={raceLinks} />
          {extras && <YourClubCard club={extras.club} />}
        </>
      )}
      {/* The first-time tour (decision 137): once per person, and again from Account. */}
      <GoTour ready={shown !== null && extrasSettled} club={extras?.available ?? false} />
    </main>
  );
}
