import { useState } from "react";
import { useParams } from "react-router-dom";
import { eventDates } from "./raceDates";
import { getSupabase } from "../lib/supabase";
import { saveErrorMessage } from "../week/saveErrorMessage";
import { loadFleet } from "./clubService";
import { canSayPaid, type MyFee, statusText } from "./feeRules";
import { loadFees, saysPaid } from "./feeService";
import { GoCard } from "./GoCard";
import { GoLink } from "./GoLink";
import { loadMe, todayKey } from "./goData";
import { poundsText } from "./money";
import { LoadFailed, Loading } from "./PageStates";
import { PaidSheet } from "./PaidSheet";
import { crewText, vehicleLine, vehicleTitle } from "./raceRules";
import { answerDriving, type DriverAnswer, loadRace, type RaceTravel } from "./raceService";
import { loadMyRules, loadMySafety } from "./safetyService";
import { Label, SubPage } from "./SubPage";
import { usePageLoad } from "./usePageLoad";

function GettingThere({ travel, me }: { travel: RaceTravel; me: string }) {
  if (!travel.published) {
    return <p className="go-text go-sec">Travel isn’t out yet. Your coaches will tell you when it is.</p>;
  }
  const v = travel.vehicle;
  if (!v) {
    return (
      <div className="go-link-row">
        <span>No seat yet</span>
        <span className="go-row-value go-faint">Ask your coaches</span>
      </div>
    );
  }
  const line = vehicleLine(v, me, travel.passengers, travel.names);
  return (
    <div className="week-row go-todo-row">
      <p className="go-todo-title"><span>{vehicleTitle(v, me, travel.names)}</span></p>
      {line && <p className="week-sub num">{line}</p>}
      {v.note && <p className="week-sub go-pre">{v.note}</p>}
    </div>
  );
}

/** I can drive: No or Car, and with a car how many seats (counting them). */
function CanDrive({ eventId, answer, over, onSaved }: { eventId: string; answer: DriverAnswer; over: boolean; onSaved: () => void }) {
  const [drives, setDrives] = useState<"no" | "car" | null>(answer.drives);
  const [seats, setSeats] = useState<number>(answer.seats ?? 4);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async (d: "no" | "car", s: number) => {
    setBusy(true);
    setError(null);
    const before = { drives, seats };
    setDrives(d);
    setSeats(s);
    try {
      await answerDriving(getSupabase(), eventId, d, s);
      onSaved();
    } catch (e) {
      setDrives(before.drives);
      setSeats(before.seats);
      setError(saveErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <div className="go-link-row">
        <span id={`drive-${eventId}`}>I can drive</span>
        <span className="go-row-value go-seg" role="group" aria-labelledby={`drive-${eventId}`}>
          {(["no", "car"] as const).map((d) => (
            <button key={d} type="button" className={`go-seg-option${drives === d ? " go-seg-on" : ""}`} aria-pressed={drives === d}
              disabled={busy || over} onClick={() => void save(d, seats)}>
              {d === "no" ? "No" : "Car"}
            </button>
          ))}
        </span>
      </div>
      {drives === "car" && (
        <div className="go-link-row">
          <label htmlFor={`seats-${eventId}`}>Seats, counting you</label>
          <span className="go-row-value">
            <select id={`seats-${eventId}`} className="go-select num" value={seats} disabled={busy || over} onChange={(e) => void save("car", Number(e.target.value))}>
              {Array.from({ length: 9 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </span>
        </div>
      )}
      {error && <p className="form-error week-error go-row-error" role="alert">{error}</p>}
    </>
  );
}

function EntryFee({ fee, perSeat, onPaid }: { fee: MyFee | null; perSeat: number | null; onPaid: () => void }) {
  const [paying, setPaying] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const amount = fee?.mine ? fee.mine.duePence : fee?.amountPence ?? perSeat;
  if (amount === null || amount === undefined) return null;
  const label = `Entry fee · ${poundsText(amount)}`;
  const send = async (how: string) => {
    if (!fee) return;
    setBusy(true);
    setError(null);
    try {
      await saysPaid(getSupabase(), fee.id, how);
      setPaying(false);
      onPaid();
    } catch (e) {
      setError(saveErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  if (!fee?.mine) {
    return (
      <div className="go-link-row">
        <span className="num">{label}</span>
        <span className="go-row-value go-faint">Not asked for yet</span>
      </div>
    );
  }
  return (
    <>
      <div className="go-link-row">
        <span className="num">{label}</span>
        {canSayPaid(fee) && !paying ? (
          <button className="go-row-value go-row-button go-brand" type="button" onClick={() => setPaying(true)}>I’ve paid</button>
        ) : (
          <span className={`go-row-value ${fee.mine.status === "paid" || fee.mine.status === "waived" ? "go-ok" : "go-sec"}`}>{statusText(fee)}</span>
        )}
      </div>
      {paying && (
        <div className="go-row-inset">
          <PaidSheet title={fee.title} busy={busy} onCancel={() => setPaying(false)} onSend={(how) => void send(how)} />
        </div>
      )}
      {canSayPaid(fee) && !paying && (
        <GoLink className="go-link-row" to={`/fee/${fee.id}`}>
          <span>How to pay</span>
          <span className="go-row-value go-brand">Open</span>
        </GoLink>
      )}
      {error && <p className="form-error week-error go-row-error" role="alert">{error}</p>}
    </>
  );
}

/** A race for the rower: their crew, Getting there (their seat once travel is published, and I can drive), and Before
 * you race (British Rowing no. and the entry fee). */
export function RacePage() {
  const { eventId = "" } = useParams();
  const { data, failed, reload } = usePageLoad(async (client) => {
    const me = await loadMe(client);
    const race = await loadRace(client, me, eventId);
    if (!race) return { me, race: null, fee: null, safety: null, rules: null, fleet: null };
    const quiet = <T,>(p: Promise<T>, fallback: T) => p.catch(() => fallback);
    const [fees, safety, rules, fleet] = await Promise.all([
      quiet(loadFees(client, me), null),
      quiet(loadMySafety(client, me), null),
      quiet(loadMyRules(client, me), null),
      me.clubId ? quiet(loadFleet(client, me.clubId), null) : Promise.resolve(null),
    ]);
    const fee = fees?.find((f) => f.raceEventId === eventId && f.forMe) ?? null;
    return { me, race, fee, safety, rules, fleet };
  });
  const [notice, setNotice] = useState<string | null>(null);
  if (failed) return <SubPage title="Race"><LoadFailed what="this race" onRetry={() => void reload()} /></SubPage>;
  if (!data) return <SubPage title="Race"><Loading /></SubPage>;
  const { race, me, fee, safety, rules, fleet } = data;
  if (!race) return <SubPage title="Race"><p className="form-notice">This race isn’t in your club’s calendar any more.</p></SubPage>;
  const { event } = race;
  const over = todayKey() > event.lastDay;
  const sub = [eventDates(event.firstDay, event.lastDay), event.place, crewText(race.crews)].filter(Boolean).join(" · ");
  const brNeeded = rules?.needsBrToRace ?? false;
  const showBefore = safety !== null || fee !== null || event.entryFeePence !== null;
  return (
    <SubPage title={event.name}>
      {sub && <p className="week-sub go-page-sub num">{sub}</p>}
      {notice && <p className="form-notice" role="status">{notice}</p>}
      {race.travel && (
        <>
          <Label>Getting there</Label>
          <GoCard>
            <GettingThere travel={race.travel} me={me.id} />
            {race.driver && <CanDrive eventId={event.id} answer={race.driver} over={over} onSaved={() => setNotice("Saved. Your coaches can see it when they plan travel.")} />}
          </GoCard>
        </>
      )}
      {showBefore && (
        <>
          <Label>Before you race</Label>
          <GoCard>
            {safety && (
              <GoLink className="go-link-row" to="/safety">
                <span>British Rowing no.</span>
                {safety.brNumber ? (
                  <span className="go-row-value go-sec num">{safety.brNumber}</span>
                ) : (
                  <span className={`go-row-value ${brNeeded ? "go-warn" : "go-brand"}`}>Add</span>
                )}
              </GoLink>
            )}
            <EntryFee fee={fee} perSeat={event.entryFeePence} onPaid={() => {
              setNotice("Thanks. Your treasurer will check it and mark it paid.");
              void reload();
            }} />
          </GoCard>
        </>
      )}
      {fleet && fleet.length > 0 && (
        <>
          <Label>Something broken?</Label>
          <GoCard>
            <GoLink className="go-link-row" to="/report-damage">
              <span>Report damage to a boat</span>
              <span className="go-row-value go-brand">Report</span>
            </GoLink>
          </GoCard>
        </>
      )}
    </SubPage>
  );
}
