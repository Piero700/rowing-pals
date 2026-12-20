import type { SupabaseClient } from "@supabase/supabase-js";
import { useState } from "react";
import { Link } from "react-router-dom";
import { announce } from "../shared/announce";
import { countText } from "../shared/display";
import { AddPeopleDialog } from "./AddPeopleDialog";
import {
  amountText, audienceText, closingTag, dayWithYear, DIRECT_ACTION, feeSums, filterCount, filtered, howText, KIND_LABEL, MENU_LABEL, orderedText,
  isRemindable, PEOPLE_FILTERS, rowActions, sortMembers, undoQuestion, STATUS_LABEL, whenText, type MenuItem, type PeopleFilter,
} from "./feeRules";
import { addFeePeople, remindFee, reopenFee, setFeeMember } from "./feeService";
import { MarkPaidDialog } from "./MarkPaidDialog";
import { penceText } from "./money";
import { OrderTab } from "./OrderTab";
import { RowMenu } from "./RowMenu";
import type { Fee, FeeMember, FeeStatus, MemberAction, PaymentsData } from "./feeTypes";

const message = (e: unknown) => (e instanceof Error ? e.message : "");

/** The colour each status reads in: Paid green, Says they've paid blue, still owing amber. */
const TONE: Record<FeeStatus, string> = {
  owed: "pay-warn", says_paid: "pay-brand", part_paid: "pay-warn", paid: "pay-ok", waived: "pay-faint", declined: "pay-faint",
};
const MARK: Partial<Record<FeeStatus, string>> = { says_paid: "● ", paid: "✓ " };

/** The chosen fee (drafts B and D): what it is, how much has come in, and everyone on it with the treasurer's buttons.
 *  A kit order has People and Order tabs. */
export function FeeDetail({ fee, data, today, client, show, onShow, tab, onTab, editTo, inView, onChanged }: {
  fee: Fee;
  data: PaymentsData;
  /** "YYYY-MM-DD". */
  today: string;
  client: () => SupabaseClient;
  show: PeopleFilter;
  onShow: (f: PeopleFilter) => void;
  tab: "people" | "order";
  onTab: (t: "people" | "order") => void;
  editTo: string;
  /** The people the Squad filter leaves in view; null for everyone. */
  inView: Set<string> | null;
  /** Something was changed: read again. */
  onChanged: () => Promise<void>;
}) {
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<{ member: FeeMember; mode: "paid" | "part_paid" } | null>(null);
  const [adding, setAdding] = useState(false);

  const nameOf = (id: string) => data.people.get(id)?.name ?? "Former member";
  const members = inView ? fee.members.filter((m) => inView.has(m.userId)) : fee.members;
  const sums = feeSums(members);
  const closing = closingTag(fee, today);
  const late = fee.dueOn !== null && fee.dueOn < today && sums.owedPence > 0;
  const declined = members.filter((m) => m.status === "declined");
  const query = search.trim().toLowerCase();
  const rows = sortMembers(filtered(members, show), nameOf).filter((m) => query === "" || nameOf(m.userId).toLowerCase().includes(query));
  const kit = fee.kind === "pick";
  const notOn = [...data.people.values()]
    .filter((p) => !fee.members.some((m) => m.userId === p.id && m.status !== "declined") && !fee.peopleIds.includes(p.id) && p.inClub)
    .sort((a, b) => a.name.localeCompare(b.name, "en-GB", { sensitivity: "base" }));

  async function run(key: string, work: () => Promise<unknown>, said: string, failed: string) {
    setBusy(key);
    setError(null);
    try {
      await work();
      announce(said);
      await onChanged();
    } catch (e) {
      setError(`${failed} ${message(e)}`.trim());
    } finally {
      setBusy(null);
    }
  }

  const act = (m: FeeMember, action: MemberAction, extra?: { amountPence?: number; paidOn?: string; method?: string }) =>
    setFeeMember(client(), fee.id, m.userId, action, extra);

  const onMenu = (m: FeeMember, item: MenuItem) => {
    if (item === "part_paid") {
      setDialog({ member: m, mode: "part_paid" });
      return;
    }
    const action = DIRECT_ACTION[item];
    // Undo clears what was recorded (amount, day, how), so it asks first when there is something to lose.
    if (item === "undo") {
      const question = undoQuestion(m, nameOf(m.userId), today);
      if (question !== null && !window.confirm(question)) return;
    }
    if (action) void run(m.userId, () => act(m, action), `${nameOf(m.userId)}: ${MENU_LABEL[item]}.`, "Couldn’t change it.");
  };

  // With the Squad filter on, only the people in view are reminded: the button's number is the number reminded.
  const remind = async () => {
    setBusy("remind");
    setError(null);
    try {
      const n = await remindFee(client(), fee.id, inView ? members.filter(isRemindable).map((m) => m.userId) : null);
      announce(`Reminded ${countText(n, "person", "people")}.`);
      await onChanged();
    } catch (e) {
      setError(`Couldn’t send the reminder. ${message(e)}`.trim());
    } finally {
      setBusy(null);
    }
  };

  const tags = (
    <>
      {fee.kind === "pick" ? <span className="pay-tag">{KIND_LABEL.pick}</span> : fee.amountPence !== null && <span className="pay-tag num">{penceText(fee.amountPence)} each</span>}
      {fee.dueOn !== null && <span className={late ? "pay-tag pay-warn num" : "pay-tag num"}>{`${late ? "Was due" : "Due"} ${dayWithYear(fee.dueOn, today)}`}</span>}
      {closing && <span className="pay-tag num">{closing}</span>}
    </>
  );

  const ordered = new Set(fee.orders.map((o) => o.userId)).size;
  const meta = [
    audienceText(fee, data.squads),
    kit ? `${countText(ordered, "person", "people")} ordered · ${penceText(sums.duePence)} ordered, ${penceText(sums.paidPence)} paid`
      : fee.kind === "signup" ? `${fee.places === null ? countText(sums.people, "place") + " taken" : `${sums.people} of ${fee.places} places taken`}`
        : countText(sums.people, "person", "people"),
    fee.howToPay ?? "",
  ].filter(Boolean).join(" · ");

  return (
    <article className="pay-detail" aria-labelledby={`fee-${fee.id}`}>
      {!kit && <p className="pay-kicker">{fee.audience === "people" ? "A race’s crews" : KIND_LABEL[fee.kind]}</p>}
      <div className="pay-title-row">
        <h2 id={`fee-${fee.id}`}>{fee.title}</h2>
        {tags}
        <div className="pay-title-actions">
          {fee.closedAt !== null && (
            <button type="button" className="pay-button" disabled={busy !== null}
              onClick={() => void run("reopen", () => reopenFee(client(), fee.id), "Fee reopened.", "Couldn’t reopen it.")}>Reopen</button>
          )}
          <Link className="pay-button" to={editTo}>Edit</Link>
          {sums.toRemind > 0 && (
            <button type="button" className="pay-button num" disabled={busy !== null} onClick={() => void remind()}>{`Remind the ${sums.toRemind}`}</button>
          )}
        </div>
      </div>
      <p className="pay-meta num">{meta}</p>
      {!kit && sums.duePence > 0 && (
        <div className="pay-progress">
          <div className="pay-bar" role="img" aria-label={`${penceText(sums.paidPence)} of ${penceText(sums.duePence)} paid`}>
            <div className="pay-bar-fill" style={{ width: `${Math.min(100, Math.round((sums.paidPence / sums.duePence) * 100))}%` }} />
          </div>
          <span className="pay-progress-text num">{`${penceText(sums.paidPence)} of ${penceText(sums.duePence)} paid`}</span>
        </div>
      )}
      {error && <p className="cal-error" role="alert">{error}</p>}

      {kit && (
        <div className="cal-segment pay-tabs" role="group" aria-label="Show">
          <button type="button" className="cal-segment-button num" aria-pressed={tab === "people"} onClick={() => onTab("people")}>{`People ${sums.people}`}</button>
          <button type="button" className="cal-segment-button" aria-pressed={tab === "order"} onClick={() => onTab("order")}>Order</button>
        </div>
      )}

      {kit && tab === "order" ? (
        <OrderTab fee={inView ? { ...fee, orders: fee.orders.filter((o) => inView.has(o.userId)) } : fee} sums={{ paid: sums.settled, unpaid: sums.people - sums.settled }} />
      ) : (
        <>
          <div className="pay-toolbar">
            {PEOPLE_FILTERS.map((f) => (
              <button key={f.id} type="button" className={show === f.id ? "cf-chip cf-chip-set pay-chip num" : "cf-chip pay-chip num"} aria-pressed={show === f.id}
                onClick={() => onShow(f.id)}>
                {`${f.label} ${filterCount(members, f.id)}`}
              </button>
            ))}
            <div className="pay-toolbar-end">
              <input className="pay-search" type="search" placeholder="Search" aria-label="Search people" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
          </div>
          {rows.length === 0 ? (
            <p className="cal-note">
              {sums.people === 0
                ? fee.kind === "signup" ? "Nobody has signed up yet." : kit ? "Nobody has ordered yet." : "Nobody is on this fee yet."
                : "Nobody matches."}
            </p>
          ) : (
            <div className="pay-scroll">
              <table className="pay-table">
                <thead>
                  <tr>
                    <th scope="col">Name</th>
                    <th scope="col">Status</th>
                    <th scope="col">When</th>
                    <th scope="col">How</th>
                    {kit && <th scope="col">Ordered</th>}
                    <th scope="col" className="pay-num">Amount</th>
                    <th scope="col"><span className="coach-visually-hidden">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((m) => {
                    const name = nameOf(m.userId);
                    const acts = rowActions(m, fee.canPayInParts);
                    const when = whenText(m, today);
                    return (
                      <tr key={m.userId}>
                        <th scope="row" className="pay-wrap">{name}</th>
                        <td className={TONE[m.status]}>{`${MARK[m.status] ?? ""}${STATUS_LABEL[m.status]}`}</td>
                        <td className={when.startsWith("Reminded") ? "pay-faint num" : "pay-sec num"}>{when}</td>
                        <td className="pay-sec pay-wrap">{howText(m)}</td>
                        {kit && <td className="pay-sec pay-wrap">{orderedText(fee, m.userId)}</td>}
                        <td className="pay-num">{amountText(m)}</td>
                        <td className="pay-num">
                          <span className="pay-row-actions">
                            {acts.main === "confirm" && (
                              <button type="button" className="pay-button" disabled={busy !== null} aria-label={`Confirm ${name}`}
                                onClick={() => void run(m.userId, () => act(m, "confirm"), `${name}: Paid.`, "Couldn’t confirm it.")}>Confirm</button>
                            )}
                            {acts.main === "mark" && (
                              <button type="button" className="pay-button" disabled={busy !== null} aria-label={`Mark ${name} paid`}
                                onClick={() => setDialog({ member: m, mode: "paid" })}>Mark paid</button>
                            )}
                            <RowMenu label={`More for ${name}`} disabled={busy !== null} items={acts.menu.map((id) => ({ id, label: MENU_LABEL[id] }))}
                              onPick={(id) => onMenu(m, id as MenuItem)} />
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {declined.length > 0 && (
            <p className="pay-hint">{`Not this time: ${declined.map((m) => nameOf(m.userId)).sort().join(", ")}`}</p>
          )}
          <p className="pay-hint">
            {fee.kind === "group" && fee.audience !== "people"
              ? `${fee.closedAt ? "It’s closed: nobody new is added." : `Anyone who joins ${fee.audience === "club" ? "the club" : "these squads"} is added to this fee until you close it.`} A coach who doesn’t row isn’t on it unless you add them.`
              : fee.kind === "signup" ? "Rowers tap I want a place on their phone, and only then owe it."
                : kit ? "Rowers pick items and sizes on their phone until it closes; what they pick is what they owe." : "Everyone crewed for the race owes it."}
            {" "}
            <button type="button" className="pay-link" onClick={() => setAdding(true)}>Add people</button>
          </p>
        </>
      )}

      {dialog && (
        <MarkPaidDialog name={nameOf(dialog.member.userId)} member={dialog.member} mode={dialog.mode} today={today} canPayInParts={fee.canPayInParts} onClose={() => setDialog(null)}
          onSave={async (v) => {
            await act(dialog.member, dialog.mode, v);
            announce(`${nameOf(dialog.member.userId)}: ${v.amountPence >= dialog.member.duePence ? "Paid" : "Part paid"}.`);
            await onChanged();
          }} />
      )}
      {adding && (
        <AddPeopleDialog feeTitle={fee.title} people={notOn} kitOrder={kit} onClose={() => setAdding(false)}
          onAdd={async (ids) => {
            const n = await addFeePeople(client(), fee.id, ids);
            announce(`Added ${countText(n, "person", "people")}.`);
            await onChanged();
          }} />
      )}
    </article>
  );
}
