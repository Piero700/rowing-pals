import { useState } from "react";
import { orderTable, orderText, sizesText } from "./feeRules";
import { penceText } from "./money";
import { GroupedCard } from "../../components/GroupedCard";
import type { Fee } from "./feeTypes";

/** The two figures beside a kit order's totals. */
export interface OrderSums {
  /** Paid in full or waived. */
  paid: number;
  /** Still to pay something. */
  unpaid: number;
}

/** A kit order's Order tab (draft D): every item by size, added up into the list the kit secretary sends the supplier,
 *  with Copy order; beside it the items and how many have paid. */
export function OrderTab({ fee, sums }: { fee: Fee; sums: OrderSums }) {
  const table = orderTable(fee);
  const [copied, setCopied] = useState<"yes" | "failed" | null>(null);

  async function copy() {
    try {
      await navigator.clipboard.writeText(orderText(table));
      setCopied("yes");
    } catch {
      setCopied("failed");
    }
  }

  return (
    <div className="pay-order">
      <div className="pay-order-main">
        {table.totals.total === 0 ? (
          <p className="cal-note">Nobody has ordered yet.</p>
        ) : (
          <div className="pay-scroll">
            <table className="pay-table">
              <thead>
                <tr>
                  <th scope="col">Item</th>
                  <th scope="col" className="pay-num">Price</th>
                  {table.sizes.map((s) => <th key={s} scope="col" className="pay-num">{s}</th>)}
                  <th scope="col" className="pay-num">Total</th>
                  <th scope="col" className="pay-num">Cost</th>
                </tr>
              </thead>
              <tbody>
                {table.rows.map((r) => (
                  <tr key={r.itemId}>
                    <th scope="row"><b>{r.name}</b></th>
                    <td className="pay-num">{penceText(r.pricePence)}</td>
                    {table.sizes.map((s) => {
                      const n = r.counts.get(s) ?? 0;
                      return <td key={s} className={n === 0 ? "pay-num pay-faint" : "pay-num"}>{n}</td>;
                    })}
                    <td className="pay-num"><b>{r.total}</b></td>
                    <td className="pay-num">{penceText(r.costPence)}</td>
                  </tr>
                ))}
                <tr className="pay-total">
                  <th scope="row">Total</th>
                  <td />
                  {table.sizes.map((s) => <td key={s} className="pay-num">{table.totals.counts.get(s) ?? 0}</td>)}
                  <td className="pay-num">{table.totals.total}</td>
                  <td className="pay-num">{penceText(table.totals.costPence)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
        <div className="pay-copy">
          <button type="button" className="pay-button" disabled={table.totals.total === 0} onClick={() => void copy()}>Copy order</button>
          <span className="pay-hint" aria-live="polite">
            {copied === "yes" ? "Copied. Paste it into an email to the supplier." : copied === "failed" ? "Couldn’t copy it. Select the table and copy it instead." : "Copies this table to paste into an email to the supplier."}
          </span>
        </div>
      </div>
      <aside className="pay-order-side" aria-label="Items">
        <h3>Items</h3>
        <GroupedCard>
          {fee.items.map((i) => (
            <div key={i.id} className="grouped-row">
              <span className="grouped-row-label">{i.name}</span>
              <span className="grouped-row-value num">{`${penceText(i.pricePence)} · ${sizesText(i.sizes)}`}</span>
            </div>
          ))}
        </GroupedCard>
        <p className="pay-hint">Items and prices are fixed once someone has ordered, so nobody’s total changes under them.</p>
        <div className="pay-stats">
          <div className="pay-stat"><b>{sums.paid}</b><span>Paid</span></div>
          <div className="pay-stat"><b>{sums.unpaid}</b><span>Not paid</span></div>
        </div>
      </aside>
    </div>
  );
}
