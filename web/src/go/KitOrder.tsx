import { useEffect, useMemo, useState } from "react";
import { getSupabase } from "../lib/supabase";
import { saveErrorMessage } from "../week/saveErrorMessage";
import { canChangeOrder, type FeeItem, isOpen, type MyFee, type OrderLine, orderProblem, orderToSend, orderTotal } from "./feeRules";
import { loadOrder, saveOrder } from "./feeService";
import { GoCard } from "./GoCard";
import { dayName, type Me } from "./goData";
import { poundsText } from "./money";
import { LoadFailed, Loading } from "./PageStates";
import { Label } from "./SubPage";

/** Most anyone orders of one thing. The database takes up to 50. */
const MOST = 10;

/** Every item with at least one line to fill in: what they ordered, or an empty line. */
export function editableLines(items: FeeItem[], ordered: OrderLine[]): OrderLine[] {
  return items.flatMap((item) => {
    const mine = ordered.filter((l) => l.itemId === item.id);
    return mine.length > 0 ? mine : [{ itemId: item.id, size: item.sizes.length === 1 ? item.sizes[0] : "", quantity: 0 }];
  });
}

function fixedReason(fee: MyFee, today: string): string {
  if (!isOpen(fee, today)) return "The order has closed, so your order is fixed.";
  return "You’ve paid for it, so your order is fixed. Ask your treasurer to change it.";
}

/** A kit order: each person picks items, sizes and how many; the total is what they owe. They can change it until it
 * closes (and while they haven’t paid); after that it is fixed. */
export function KitOrder({ fee, me, today, onSaved }: { fee: MyFee; me: Me; today: string; onSaved: (notice: string | null) => void }) {
  const [order, setOrder] = useState<{ items: FeeItem[]; ordered: OrderLine[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [lines, setLines] = useState<OrderLine[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const read = async () => {
    try {
      const got = await loadOrder(getSupabase(), me, fee.id);
      setOrder({ items: got.items, ordered: got.lines });
      setLines(editableLines(got.items, got.lines));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  };
  useEffect(() => {
    void read();
  }, [fee.id]);

  const items = order?.items ?? [];
  const total = useMemo(() => orderTotal(items, lines), [items, lines]);
  if (failed) return <LoadFailed what="the order" onRetry={() => void read()} />;
  if (!order) return <Loading />;

  const changeable = canChangeOrder(fee, today);
  const hadOrder = order.ordered.length > 0;

  if (!changeable) {
    return (
      <>
        <Label>Your order</Label>
        <GoCard>
          {order.ordered.length === 0 && <p className="go-text go-sec">You didn’t order anything.</p>}
          {order.ordered.map((l) => {
            const item = items.find((i) => i.id === l.itemId);
            return item ? (
              <div className="go-link-row" key={`${l.itemId}-${l.size}`}>
                <span>{[item.name, l.size || null].filter(Boolean).join(" · ")} <span className="go-sec num">× {l.quantity}</span></span>
                <span className="go-row-value num">{poundsText(item.pricePence * l.quantity)}</span>
              </div>
            ) : null;
          })}
          {order.ordered.length > 0 && (
            <div className="go-link-row go-total">
              <span>Total</span>
              <span className="go-row-value num">{poundsText(orderTotal(items, order.ordered))}</span>
            </div>
          )}
        </GoCard>
        <p className="form-notice">{fixedReason(fee, today)}</p>
      </>
    );
  }

  const set = (index: number, change: Partial<OrderLine>) => setLines((all) => all.map((l, i) => (i === index ? { ...l, ...change } : l)));
  const addSize = (item: FeeItem) => setLines((all) => {
    const last = all.map((l) => l.itemId).lastIndexOf(item.id);
    return [...all.slice(0, last + 1), { itemId: item.id, size: "", quantity: 0 }, ...all.slice(last + 1)];
  });
  const send = async () => {
    const problem = orderProblem(items, lines);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const owed = await saveOrder(getSupabase(), fee.id, orderToSend(items, lines));
      await read();
      onSaved(owed > 0 ? `Ordered. You owe ${poundsText(owed)}: How to pay is below.` : "Your order is removed.");
    } catch (e) {
      setError(saveErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const label = total === 0 ? (hadOrder ? "Remove my order" : "Order") : hadOrder ? "Save order" : "Order";

  return (
    <>
      <Label>Pick what you want</Label>
      <GoCard>
        {items.length === 0 && <p className="go-text go-sec">Nothing to order yet.</p>}
        {items.map((item) => {
          const mine = lines.map((l, index) => ({ l, index })).filter((x) => x.l.itemId === item.id);
          const canAdd = item.sizes.length > 1 && mine.every((x) => x.l.size && x.l.quantity > 0) && mine.length < item.sizes.length;
          return (
            <div className="go-kit-row" key={item.id}>
              <span className="go-kit-name">{item.name} · <span className="num">{poundsText(item.pricePence)}</span></span>
              <span className="go-kit-controls">
                {mine.map(({ l, index }) => (
                  <span className="go-kit-line" key={index}>
                    {item.sizes.length > 0 && (
                      <select className="go-select" aria-label={`Size of ${item.name}`} value={l.size} onChange={(e) => set(index, { size: e.target.value, quantity: l.quantity || 1 })}>
                        <option value="">Size</option>
                        {item.sizes.map((s) => <option key={s} value={s}>{s}</option>)}
                      </select>
                    )}
                    <select className="go-select num" aria-label={`How many ${item.name}`} value={l.quantity} onChange={(e) => set(index, { quantity: Number(e.target.value) })}>
                      {Array.from({ length: MOST + 1 }, (_, n) => <option key={n} value={n}>{`× ${n}`}</option>)}
                    </select>
                  </span>
                ))}
                {canAdd && <button className="week-text-button" type="button" onClick={() => addSize(item)}>Another size</button>}
              </span>
            </div>
          );
        })}
      </GoCard>
      <div className="form-gap" />
      <GoCard>
        <div className="go-link-row go-total">
          <span>Total</span>
          <span className="go-row-value num">{poundsText(total)}</span>
        </div>
      </GoCard>
      <div className="form-gap" />
      <button className="form-button" type="button" disabled={busy || (total === 0 && !hadOrder)} onClick={() => void send()}>
        {busy ? "Saving…" : label}
      </button>
      {error && <p className="form-error" role="alert">{error}</p>}
      <p className="form-notice">{fee.signupBy ? `You can change your order until it closes on ${dayName(fee.signupBy)}.` : "You can change your order until it closes."}</p>
    </>
  );
}
