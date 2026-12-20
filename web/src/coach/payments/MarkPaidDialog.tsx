import { useId, useRef, useState } from "react";
import { GroupedCard } from "../../components/GroupedCard";
import { useDialog } from "../shared/useDialog";
import { parsePounds, penceText, poundsInput } from "./money";
import type { FeeMember } from "./feeTypes";

/** The ways people usually pay, offered as they type How. */
const METHODS = ["Bank transfer", "Cash"];

/** Mark paid or Part paid: the day, how, and the amount paid so far. Nobody pays through the app: this records it. */
export function MarkPaidDialog({ name, member, mode, today, canPayInParts = true, onSave, onClose }: {
  name: string;
  /** The fee's Can pay in parts. Off: Mark paid asks for the whole amount rather than quietly recording Part paid. */
  canPayInParts?: boolean;
  member: FeeMember;
  mode: "paid" | "part_paid";
  /** "YYYY-MM-DD". */
  today: string;
  onSave: (v: { amountPence: number; paidOn: string; method: string }) => Promise<void>;
  onClose: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const heading = useId();
  const [amount, setAmount] = useState(() => poundsInput(mode === "paid" ? member.duePence : member.paidPence > 0 ? member.paidPence : null));
  const [paidOn, setPaidOn] = useState(() => (mode === "part_paid" && member.paidOn ? member.paidOn : today));
  const [method, setMethod] = useState(() => member.method ?? member.saysPaidHow ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useDialog(root, onClose, { busy });

  const pence = parsePounds(amount);
  let problem: string | null = null;
  if (pence === null) problem = "Enter the amount paid.";
  else if (mode === "part_paid" && (pence === 0 || pence >= member.duePence)) problem = `Part paid is less than they owe (${penceText(member.duePence)}).`;
  else if (mode === "paid" && !canPayInParts && pence < member.duePence) problem = `This fee is paid all at once: enter the full ${penceText(member.duePence)}.`;
  else if (paidOn === "") problem = "Choose the day it was paid.";
  const short = mode === "paid" && canPayInParts && pence !== null && pence < member.duePence;

  async function save() {
    if (problem !== null || pence === null) return;
    setBusy(true);
    setError(null);
    try {
      await onSave({ amountPence: pence, paidOn, method });
      onClose();
    } catch (e) {
      setError(`Couldn’t save it. ${e instanceof Error ? e.message : ""}`.trim());
      setBusy(false);
    }
  }

  return (
    <div className="pe-scrim">
      <div ref={root} className="pe-dialog ats" role="dialog" aria-modal="true" aria-labelledby={heading}>
        <div className="bt-add-head">
          <h2 id={heading}>{mode === "paid" ? "Mark paid" : "Part paid"} · {name}</h2>
          <button type="button" className="pe-text-button" onClick={onClose} disabled={busy}>Cancel</button>
        </div>
        <p className="num">{`Owes ${penceText(member.duePence)}.${member.paidPence > 0 ? ` Paid so far: ${penceText(member.paidPence)}.` : ""}`}</p>
        <GroupedCard>
          <div className="grouped-row">
            <label className="grouped-row-label" htmlFor={`${heading}-on`}>Paid on</label>
            <span className="grouped-row-value">
              <input id={`${heading}-on`} className="grouped-input num" type="date" value={paidOn} max={today} onChange={(e) => setPaidOn(e.target.value)} />
            </span>
          </div>
          <div className="grouped-row">
            <label className="grouped-row-label" htmlFor={`${heading}-how`}>How</label>
            <span className="grouped-row-value">
              <input id={`${heading}-how`} className="grouped-input" list={`${heading}-methods`} maxLength={80} placeholder="Bank transfer"
                value={method} onChange={(e) => setMethod(e.target.value)} />
              <datalist id={`${heading}-methods`}>{METHODS.map((m) => <option key={m} value={m} />)}</datalist>
            </span>
          </div>
          <div className="grouped-row">
            <label className="grouped-row-label" htmlFor={`${heading}-amount`}>{mode === "paid" ? "Amount" : "Paid so far"}</label>
            <span className="grouped-row-value">
              <input id={`${heading}-amount`} className="grouped-input num" inputMode="decimal" autoComplete="off" placeholder="£0"
                value={amount} onChange={(e) => setAmount(e.target.value)} />
            </span>
          </div>
        </GroupedCard>
        <p className="form-notice">
          {mode === "part_paid" ? "The total they’ve paid so far." : short ? "Less than they owe shows as Part paid." : "The total they’ve paid."}
        </p>
        <div className="pe-dialog-buttons">
          <button type="button" className="pe-dialog-button" onClick={() => void save()} disabled={problem !== null || busy}>{busy ? "Saving…" : "Save"}</button>
          {problem !== null && amount !== "" && <p className="cal-error" aria-live="polite">{problem}</p>}
          {error && <p className="cal-error" role="alert">{error}</p>}
        </div>
      </div>
    </div>
  );
}
