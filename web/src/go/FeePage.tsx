import { type ReactNode, useState } from "react";
import { useParams } from "react-router-dom";
import { getSupabase } from "../lib/supabase";
import { saveErrorMessage } from "../week/saveErrorMessage";
import { canAnswerSignup, canSayPaid, dueText, firstLine, isOpen, leftToPay, type MyFee, placesLeft, placesText, statusText } from "./feeRules";
import { answerSignup, loadFees, saysPaid } from "./feeService";
import { GoCard } from "./GoCard";
import { dayName, loadMe, type Me, todayKey } from "./goData";
import { KitOrder } from "./KitOrder";
import { poundsText } from "./money";
import { LoadFailed, Loading } from "./PageStates";
import { PaidSheet } from "./PaidSheet";
import { Label, SubPage } from "./SubPage";
import { usePageLoad } from "./usePageLoad";

function Row({ label, children, tone = "go-sec" }: { label: string; children: ReactNode; tone?: string }) {
  return (
    <div className="go-link-row">
      <span>{label}</span>
      <span className={`go-row-value num ${tone}`}>{children}</span>
    </div>
  );
}

/** What the rower owes and how they stand: shared by every kind of fee. */
function Yours({ fee, today }: { fee: MyFee; today: string }) {
  const mine = fee.mine;
  const paidTone = mine?.status === "paid" || mine?.status === "waived" ? "go-ok" : mine?.status === "owed" && fee.dueOn && fee.dueOn < today ? "go-warn" : "go-sec";
  return (
    <GoCard label="Yours">
      <Row label="Status" tone={paidTone}>{statusText(fee)}</Row>
      {mine && mine.status !== "declined" && <Row label="To pay">{poundsText(mine.duePence)}</Row>}
      {mine && mine.paidPence > 0 && mine.status !== "paid" && <Row label="Paid so far">{poundsText(mine.paidPence)}</Row>}
      {mine && mine.status === "part_paid" && <Row label="Left to pay">{poundsText(leftToPay(mine))}</Row>}
      {mine?.status === "says_paid" && mine.saysPaidHow && <Row label="How you paid">{mine.saysPaidHow}</Row>}
      {fee.dueOn && mine?.status !== "paid" && mine?.status !== "waived" && mine?.status !== "declined" && (
        <Row label="Due" tone={fee.dueOn < today ? "go-warn" : "go-sec"}>{dayName(fee.dueOn)}</Row>
      )}
    </GoCard>
  );
}

function HowToPay({ fee }: { fee: MyFee }) {
  return (
    <>
      <Label>How to pay</Label>
      <GoCard>
        <p className="go-text">{fee.howToPay?.trim() || "Ask your treasurer how to pay."}</p>
        {fee.canPayInParts && <p className="go-text go-sec">You can pay this in parts.</p>}
      </GoCard>
      <p className="form-notice">Nobody pays through Rowing Pals: it keeps track of who has paid.</p>
    </>
  );
}

/** I’ve paid, for anything still owed. */
function PayButton({ fee, onDone }: { fee: MyFee; onDone: (notice: string) => void }) {
  const [paying, setPaying] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!canSayPaid(fee)) return null;
  const send = async (how: string) => {
    setBusy(true);
    setError(null);
    try {
      await saysPaid(getSupabase(), fee.id, how);
      setPaying(false);
      onDone("Thanks. Your treasurer will check it and mark it paid.");
    } catch (e) {
      setError(saveErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      {paying ? (
        <PaidSheet title={fee.title} busy={busy} onCancel={() => setPaying(false)} onSend={(how) => void send(how)} />
      ) : (
        <div className="go-buttons go-page-buttons">
          <button className="go-action go-action-main" type="button" onClick={() => setPaying(true)}>I’ve paid</button>
        </div>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
    </>
  );
}

function SignUp({ fee, today, onDone }: { fee: MyFee; today: string; onDone: (notice: string | null) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const left = placesLeft(fee);
  const can = canAnswerSignup(fee, today);
  const said = fee.mine === null ? null : fee.mine.status === "declined" ? "no" : "yes";
  const answer = async (yes: boolean) => {
    setBusy(true);
    setError(null);
    try {
      await answerSignup(getSupabase(), fee.id, yes);
      onDone(yes ? "You’re signed up. Pay when you’re ready." : null);
    } catch (e) {
      setError(saveErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Label>Sign up</Label>
      <GoCard>
        {fee.signupBy && <Row label="Sign up by">{dayName(fee.signupBy)}</Row>}
        {left !== null && <Row label="Places" tone={left > 0 ? "go-sec" : "go-warn"}>{placesText(left)}</Row>}
      </GoCard>
      {can ? (
        <div className="go-buttons go-page-buttons">
          <button className={`go-action${said === "yes" ? " go-action-on" : ""}`} type="button" aria-pressed={said === "yes"}
            disabled={busy || (said !== "yes" && left !== null && left <= 0)} onClick={() => void answer(true)}>I want a place</button>
          <button className={`go-action go-action-plain${said === "no" ? " go-action-on" : ""}`} type="button" aria-pressed={said === "no"}
            disabled={busy} onClick={() => void answer(false)}>Not this time</button>
        </div>
      ) : (
        <p className="form-notice">{!isOpen(fee, today) ? "Sign-up has closed." : "You’ve paid for your place: ask your treasurer to change it."}</p>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
    </>
  );
}

/** A fee’s page: what it is, where the rower stands, How to pay, and I’ve paid. A kit order adds what they pick. */
export function FeePage() {
  const { feeId = "" } = useParams();
  const { data, failed, reload } = usePageLoad(async (client) => {
    const me: Me = await loadMe(client);
    const fees = await loadFees(client, me, feeId);
    return { me, fee: fees?.[0] ?? null };
  });
  const [notice, setNotice] = useState<string | null>(null);
  const today = todayKey();
  if (failed) return <SubPage title="Fee"><LoadFailed what="this fee" onRetry={() => void reload()} /></SubPage>;
  if (!data) return <SubPage title="Fee"><Loading /></SubPage>;
  const { fee, me } = data;
  if (!fee || !fee.forMe) {
    return (
      <SubPage title="Fee">
        <p className="form-notice">{fee ? "This fee isn’t for you." : "This fee isn’t there any more."}</p>
      </SubPage>
    );
  }
  const done = (text: string | null) => {
    setNotice(text);
    void reload();
  };
  const sub = [
    fee.kind === "pick" ? null : fee.amountPence !== null ? `${poundsText(fee.amountPence)} each` : null,
    fee.kind === "pick" ? (fee.signupBy ? `${isOpen(fee, today) ? "Closes" : "Closed"} ${dayName(fee.signupBy)}` : null) : dueText(fee.dueOn, today),
    fee.kind === "pick" ? firstLine(fee.howToPay) : null,
  ].filter(Boolean).join(" · ");
  return (
    <SubPage title={fee.title}>
      {sub && <p className="week-sub go-page-sub num">{sub}</p>}
      {notice && <p className="form-notice" role="status">{notice}</p>}
      {fee.kind === "pick" && <KitOrder fee={fee} me={me} today={today} onSaved={done} />}
      {fee.kind === "signup" && <SignUp fee={fee} today={today} onDone={done} />}
      {(fee.kind !== "pick" || fee.mine) && (fee.kind !== "signup" || fee.mine?.status !== "declined") && (
        <>
          <Label>Yours</Label>
          <Yours fee={fee} today={today} />
          <PayButton fee={fee} onDone={done} />
          <HowToPay fee={fee} />
        </>
      )}
    </SubPage>
  );
}
