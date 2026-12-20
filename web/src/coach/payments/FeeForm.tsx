import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useMemo, useState } from "react";
import { GroupedCard } from "../../components/GroupedCard";
import { GroupedRow } from "../../components/GroupedRow";
import { SeriesChoice } from "../calendar/SeriesChoice";
import { FormFoot, FormHead } from "../calendar/v2/FormPanel";
import { announce } from "../shared/announce";
import { useUnsavedGuard } from "../shared/useUnsavedGuard";
import { audienceIds, canDeleteFee, feeNotifySummary, KIND_EXAMPLE, KIND_LABEL } from "./feeRules";
import { closeFee, deleteFee, saveFee } from "./feeService";
import { emptyForm, formOf, formProblem, newItem, snapshot, toDraft, type FeeFormState, type ItemState } from "./feeFormState";
import { parsePounds } from "./money";
import type { Fee, FeeKind, PaymentsData } from "./feeTypes";

const KINDS: FeeKind[] = ["group", "signup", "pick"];
const message = (e: unknown) => (e instanceof Error ? e.message : "");

/** Who the squads row is about, for each kind. */
const SQUADS_LABEL: Record<FeeKind, string> = { group: "Who owes it", signup: "Who can sign up", pick: "Who can order" };

/** New fee and Edit (draft C), in the right-hand panel like the Calendar's forms: what for, how much, by when, Who pays,
 *  who it's for, How to pay in the club's own words, and the line above the button saying who will be told. */
export function FeeForm({ fee, data, closeTo, client, onSaved, onDeleted }: {
  /** null for a new fee. */
  fee: Fee | null;
  data: PaymentsData;
  /** Where Close goes. */
  closeTo: string;
  client: () => SupabaseClient;
  /** After a save or a close: read again and open the fee. */
  onSaved: (feeId: string) => void;
  /** After Delete fee: read again and go back to the list. */
  onDeleted: () => void;
}) {
  const isNew = fee === null;
  const [state, setState] = useState<FeeFormState>(() => (fee ? formOf(fee) : emptyForm()));
  const [initial] = useState(() => snapshot(state));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [finished, setFinished] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [deleted, setDeleted] = useState(false);
  const dirty = finished === null && !deleted && snapshot(state) !== initial;
  useUnsavedGuard(dirty);

  // Away once saved: waiting for the render that clears `dirty` keeps the leave guard quiet.
  useEffect(() => {
    if (finished !== null) onSaved(finished);
  }, [finished]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (deleted) onDeleted();
  }, [deleted]); // eslint-disable-line react-hooks/exhaustive-deps

  const change = (patch: Partial<FeeFormState>) => setState((s) => ({ ...s, ...patch }));
  const changeItem = (key: string, patch: Partial<ItemState>) =>
    setState((s) => ({ ...s, items: s.items.map((i) => (i.key === key ? { ...i, ...patch } : i)) }));
  const toggleSquad = (id: string) =>
    setState((s) => ({ ...s, squadIds: s.squadIds.includes(id) ? s.squadIds.filter((x) => x !== id) : [...s.squadIds, id] }));

  const raceFee = fee?.audience === "people";
  const ordered = (fee?.orders.length ?? 0) > 0;
  const problem = formProblem(state);
  const reach = useMemo(() => audienceIds(data.people.values(), state.squadIds, data.squads, data.myId), [data, state.squadIds]);
  // On a group fee the admin making it owes it too when they row in the squads it covers (audienceIds leaves them out of the alert).
  const includesMe = useMemo(() => audienceIds(data.people.values(), state.squadIds, data.squads, "").includes(data.myId), [data, state.squadIds]);
  const squadNames = data.squads.filter((s) => state.squadIds.includes(s.id)).map((s) => s.name);
  const summary = feeNotifySummary({
    isNew, kind: state.kind, rowers: reach.length, squadNames, amountPence: parsePounds(state.amount),
    oldAmountPence: fee ? fee.amountPence : undefined, includesMe,
  });

  async function save() {
    if (problem !== null) return;
    setBusy(true);
    setError(null);
    try {
      const id = await saveFee(client(), fee?.id ?? null, toDraft(state));
      announce(isNew ? "Fee added." : "Saved.");
      setFinished(id);
    } catch (e) {
      setError(`Couldn’t save it. ${message(e)}`.trim());
    } finally {
      setBusy(false);
    }
  }

  async function close() {
    if (!fee) return;
    if (dirty && !window.confirm("Close this fee without saving your changes?")) return;
    setBusy(true);
    setError(null);
    try {
      await closeFee(client(), fee.id);
      announce("Fee closed.");
      setFinished(fee.id);
    } catch (e) {
      setError(`Couldn’t close it. ${message(e)}`.trim());
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!fee) return;
    setAsking(false);
    setBusy(true);
    setError(null);
    try {
      await deleteFee(client(), fee.id);
      announce("Fee deleted.");
      setDeleted(true);
    } catch (e) {
      setError(`Couldn’t delete it. ${message(e)}`.trim());
      setBusy(false);
    }
  }

  return (
    <section className="coach-page pe-page cal-sub-page pay-form">
      <FormHead title={isNew ? "New fee" : `Edit ${fee.title}`} day={null} />

      <div className="pe-group">
        <GroupedCard>
          <GroupedRow label="What for">
            <input className="grouped-input" aria-label="What for" placeholder="Training camp · Easter" maxLength={80} value={state.title}
              onChange={(e) => change({ title: e.target.value })} />
          </GroupedRow>
          {state.kind !== "pick" && (
            <GroupedRow label="Amount each">
              <input className="grouped-input num" aria-label="Amount each" inputMode="decimal" autoComplete="off" placeholder="£0" value={state.amount}
                onChange={(e) => change({ amount: e.target.value })} />
            </GroupedRow>
          )}
          <GroupedRow label="Pay by">
            <input className="grouped-input num" type="date" aria-label="Pay by" value={state.dueOn} onChange={(e) => change({ dueOn: e.target.value })} />
          </GroupedRow>
        </GroupedCard>
      </div>

      <div className="pe-group">
        <h2 className="pe-heading" id="pay-who-pays">Who pays</h2>
        <GroupedCard>
          <div role="radiogroup" aria-labelledby="pay-who-pays">
            {KINDS.map((k) => (
              <label key={k} className="pay-choice" aria-disabled={!isNew || undefined}>
                <input type="radio" name="pay-kind" checked={state.kind === k} disabled={!isNew} onChange={() => change({ kind: k })} />
                <span>{KIND_LABEL[k]}</span>
                <span className="pay-choice-example">{KIND_EXAMPLE[k]}</span>
              </label>
            ))}
          </div>
        </GroupedCard>
        {!isNew && <p className="form-notice">Who pays can’t change. Make a new fee instead.</p>}
      </div>

      <div className="pe-group">
        {raceFee ? (
          <GroupedCard>
            <GroupedRow label="Who owes it">{fee.raceName ? `${fee.raceName} crews` : "The race’s crews"}</GroupedRow>
          </GroupedCard>
        ) : (
          <>
            <h2 className="pe-heading">{SQUADS_LABEL[state.kind]}</h2>
            <GroupedCard>
              <div className="pe-chips">
                <button type="button" className="pe-chip" aria-pressed={state.squadIds.length === 0} onClick={() => change({ squadIds: [] })}>Whole club</button>
                {data.squads.map((s) => (
                  <button key={s.id} type="button" className="pe-chip" aria-pressed={state.squadIds.includes(s.id)} onClick={() => toggleSquad(s.id)}>
                    {s.name}
                  </button>
                ))}
              </div>
            </GroupedCard>
          </>
        )}
      </div>

      <div className="pe-group">
          <GroupedCard>
            {state.kind === "signup" && (
              <>
                <GroupedRow label="Places">
                  <input className="grouped-input num" aria-label="Places" inputMode="numeric" placeholder="No limit" value={state.places}
                    onChange={(e) => change({ places: e.target.value.replace(/\D/g, "").slice(0, 5) })} />
                </GroupedRow>
                <GroupedRow label="Sign up by">
                  <input className="grouped-input num" type="date" aria-label="Sign up by" value={state.signupBy} onChange={(e) => change({ signupBy: e.target.value })} />
                </GroupedRow>
              </>
            )}
            {state.kind === "pick" && (
              <GroupedRow label="Order by">
                <input className="grouped-input num" type="date" aria-label="Order by" value={state.signupBy} onChange={(e) => change({ signupBy: e.target.value })} />
              </GroupedRow>
            )}
            <GroupedRow label="Can pay in parts">
              <input className="pe-toggle" type="checkbox" aria-label="Can pay in parts" checked={state.canPayInParts}
                onChange={(e) => change({ canPayInParts: e.target.checked })} />
            </GroupedRow>
          </GroupedCard>
          <p className="form-notice">{state.canPayInParts ? "Shows Part paid as money comes in." : "Rowers pay it all at once."}</p>
      </div>

      {state.kind === "pick" && (
        <div className="pe-group">
          <h2 className="pe-heading">Items</h2>
          <GroupedCard>
            {state.items.map((item, n) => (
              <div key={item.key} className="pay-item">
                <input className="grouped-input" aria-label={`Item ${n + 1}`} placeholder="All-in-one (AIO)" maxLength={60} value={item.name}
                  disabled={ordered} onChange={(e) => changeItem(item.key, { name: e.target.value })} />
                <input className="grouped-input num" aria-label={`Price of item ${n + 1}`} inputMode="decimal" placeholder="£0" value={item.price}
                  disabled={ordered} onChange={(e) => changeItem(item.key, { price: e.target.value })} />
                <input className="grouped-input" aria-label={`Sizes of item ${n + 1}`} placeholder="XS, S, M, L, XL" value={item.sizes}
                  disabled={ordered} onChange={(e) => changeItem(item.key, { sizes: e.target.value })} />
                <button type="button" className="pay-more" aria-label={`Remove item ${n + 1}`} title="Remove" disabled={ordered || state.items.length === 1}
                  onClick={() => setState((s) => ({ ...s, items: s.items.filter((i) => i.key !== item.key) }))}>
                  <span aria-hidden="true">×</span>
                </button>
              </div>
            ))}
            {!ordered && (
              <div className="pay-item-add">
                <button type="button" className="pay-link" onClick={() => setState((s) => ({ ...s, items: [...s.items, newItem()] }))}>+ Add item</button>
              </div>
            )}
          </GroupedCard>
          <p className="form-notice">
            {ordered ? "Items and prices are fixed once someone has ordered." : "Sizes separated by commas; leave them empty for one size. What each person picks is what they owe."}
          </p>
        </div>
      )}

      <div className="pe-group">
        <h2 className="pe-heading">How to pay</h2>
        <GroupedCard>
          <textarea className="pay-howto" aria-label="How to pay" maxLength={1000} value={state.howToPay}
            placeholder="Bank transfer to the club account (see Club › Documents). Reference: your name + CAMP."
            onChange={(e) => change({ howToPay: e.target.value })} />
        </GroupedCard>
        <p className="form-notice">Rowers see this. The app never takes money or holds bank details.</p>
      </div>

      {!isNew && fee.closedAt === null && (
        <div className="pe-group">
          <button type="button" className="pay-button" disabled={busy} onClick={() => void close()}>Close fee</button>
          <p className="form-notice">Nobody new is added and sign-ups and orders stop. You can reopen it.</p>
        </div>
      )}

      {!isNew && (
        <div className="pe-group">
          {canDeleteFee(fee) ? (
            <>
              <button type="button" className="pay-button pay-button-destructive" disabled={busy} onClick={() => setAsking(true)}>Delete fee</button>
              <p className="form-notice">For a fee made by mistake. Once someone has paid, it can only be closed.</p>
            </>
          ) : <p className="form-notice">Someone has paid it, so it can only be closed.</p>}
        </div>
      )}

      <FormFoot to={closeTo} action={isNew ? "Add fee" : "Save changes"} disabled={busy || problem !== null} onAction={() => void save()} summary={summary}>
        {problem !== null && dirty && <p className="form-error" role="alert">{problem}</p>}
        {error && <p className="form-error" role="alert">{error}</p>}
      </FormFoot>
      {asking && fee && (
        <SeriesChoice
          title={`Delete ${fee.title}?`}
          message="It comes off Payments and everyone’s To do. Nobody has paid it, so no record of money is lost. Nobody is told."
          choices={[{ label: "Delete", destructive: true, onChoose: () => void remove() }]}
          dismissLabel="Cancel" onDismiss={() => setAsking(false)}
        />
      )}
    </section>
  );
}
