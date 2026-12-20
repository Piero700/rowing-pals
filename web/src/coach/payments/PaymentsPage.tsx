import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { getSupabase } from "../../lib/supabase";
import { Breadcrumb } from "../shared/Breadcrumb";
import { FilterChip } from "../shared/CoachFilterBar";
import { downloadText } from "../shared/downloadText";
import { LoadError } from "../shared/LoadError";
import { useToday } from "../shared/useToday";
import { ListPanel } from "../shell/ListPanel";
import { useWindowWidth } from "../shell/useWindowWidth";
import { PANEL_STACK_PX } from "../tokens";
import { FeeDetail } from "./FeeDetail";
import { FeeForm } from "./FeeForm";
import { feeSums, feesCsv, feeTouchesSquad, isAllPaid, isPeopleFilter, sortFees, type PeopleFilter } from "./feeRules";
import { loadPayments } from "./feeService";
import { penceText } from "./money";
import { usePaymentsAccess } from "./usePaymentsAccess";
import type { Fee, PaymentsData } from "./feeTypes";
import "./payments.css";

const LIST = "/payments";
const message = (e: unknown) => (e instanceof Error ? e.message : "");

/** Payments (decision 137, drafts B, C and D): a page in the side bar under Club, for owners, co-owners and admins. It
 *  keeps track of who has paid what; nobody pays through the app. Addresses: `/payments`, `/payments/<fee>`,
 *  `/payments/new`, `/payments/<fee>/edit`; `?list=paid` is All paid, `?show=` a People filter, `?tab=order` a kit order's
 *  Order tab, `?squad=` the Squad filter. Mount it at `/payments/*`. Anyone else, or a database without the migration, is
 *  sent to This week without a word. */
export function PaymentsPage({ clubId, client, now }: { clubId: string; client?: SupabaseClient; now?: Date }) {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [first = "", second = ""] = (useParams()["*"] ?? "").split("/").map((p) => decodeURIComponent(p));
  const isNew = first === "new";
  const feeId = !isNew && first !== "" ? first : null;
  const editing = isNew || (feeId !== null && second === "edit");
  const today = useToday(now);
  const access = usePaymentsAccess(clubId, client);
  const width = useWindowWidth();
  const db = useCallback(() => client ?? getSupabase(), [client]);

  const [data, setData] = useState<PaymentsData | null | "missing">(null);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);

  const read = useCallback(async () => {
    const found = await loadPayments(db(), clubId);
    setData(found ?? "missing");
  }, [db, clubId]);

  // Only the latest load applies.
  useEffect(() => {
    if (!access.admin) return;
    let current = true;
    setError(null);
    loadPayments(db(), clubId).then(
      (found) => current && setData(found ?? "missing"),
      (e: unknown) => current && setError(message(e)),
    );
    return () => {
      current = false;
    };
  }, [access.admin, db, clubId, tries]);

  const setParam = (name: string, value: string | null) => setParams((current) => {
    const next = new URLSearchParams(current);
    if (value === null) next.delete(name);
    else next.set(name, value);
    return next;
  });
  const keep = (path: string, drop: string[] = []) => {
    const next = new URLSearchParams(params);
    for (const d of drop) next.delete(d);
    const q = next.toString();
    return q ? `${path}?${q}` : path;
  };

  const loaded = data !== null && data !== "missing" ? data : null;
  const squad = loaded?.squads.find((s) => s.id === params.get("squad")) ?? null;
  const inView = useMemo(() => (squad ? new Set(squad.memberIds) : null), [squad]);
  const visibleFees = useMemo(() => (loaded ? loaded.fees.filter((f) => squad === null || feeTouchesSquad(f, squad)) : []), [loaded, squad]);
  const viewOf = (f: Fee): Fee => (inView ? { ...f, members: f.members.filter((m) => inView.has(m.userId)) } : f);
  const paidFees = visibleFees.filter((f) => isAllPaid(viewOf(f), today));
  const owedFees = visibleFees.filter((f) => !isAllPaid(viewOf(f), today));
  const showPaid = params.get("list") === "paid";
  const listed = sortFees(showPaid ? paidFees : owedFees, showPaid);
  const stillOwed = visibleFees.reduce((s, f) => s + feeSums(viewOf(f).members).owedPence, 0);
  const open = feeId && loaded ? loaded.fees.find((f) => f.id === feeId) ?? null : null;

  if (access.ready && !access.admin) return <Navigate to="/" replace />;
  if (data === "missing") return <Navigate to="/" replace />;

  const show: PeopleFilter = isPeopleFilter(params.get("show")) ? (params.get("show") as PeopleFilter) : "all";
  const tab = params.get("tab") === "order" ? "order" : "people";
  const exportCsv = () => loaded && downloadText(`payments-${today}.csv`, feesCsv(sortFees(loaded.fees, false), (id) => loaded.people.get(id)?.name ?? "Former member"), "text/csv;charset=utf-8");
  const afterDelete = async () => {
    try {
      await read();
    } catch {
      setTries((n) => n + 1);
    }
    navigate(keep(LIST, ["show", "tab"]));
  };

  const afterSave = async (id: string) => {
    try {
      await read();
    } catch {
      setTries((n) => n + 1);
    }
    navigate(keep(`${LIST}/${encodeURIComponent(id)}`, ["show", "tab"]));
  };

  const list = (
    <div className="pay-list">
      {loaded && (
        listed.length === 0 ? (
          <p className="cal-note">
            {loaded.fees.length === 0 ? "No fees yet. Add one with New fee." : showPaid ? "No fee is all paid yet." : "Nothing is owed."}
          </p>
        ) : (
          <table className="pay-table">
            <thead>
              <tr>
                <th scope="col">Fee</th>
                <th scope="col" className="pay-num">Paid</th>
                <th scope="col" className="pay-num">Owed</th>
              </tr>
            </thead>
            <tbody>
              {listed.map((f) => {
                const sums = feeSums(viewOf(f).members);
                const to = keep(`${LIST}/${encodeURIComponent(f.id)}`, ["show", "tab"]);
                return (
                  <tr key={f.id} className="pay-fee-row" aria-current={f.id === feeId ? "true" : undefined} onClick={() => navigate(to)}>
                    <td className="pay-wrap"><Link className="pay-fee-link" to={to} onClick={(e) => e.stopPropagation()}>{f.title}</Link></td>
                    <td className="pay-num">{`${sums.settled} of ${sums.people}`}</td>
                    <td className="pay-num">{penceText(sums.owedPence)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )
      )}
      {loaded && <p className="pay-hint">A race’s entry fee is added from the race page, with its crews already filled in.</p>}
    </div>
  );

  let panel = null;
  if (loaded && editing) {
    const editingFee = isNew ? null : open;
    panel = isNew || editingFee ? (
      <FeeForm key={isNew ? "new" : editingFee?.id} fee={editingFee} data={loaded} client={db} onSaved={(id) => void afterSave(id)} onDeleted={() => void afterDelete()}
        closeTo={keep(feeId ? `${LIST}/${encodeURIComponent(feeId)}` : LIST)} />
    ) : <p className="cal-error" role="alert">That fee no longer exists.</p>;
  } else if (loaded && feeId) {
    panel = open ? (
      <FeeDetail key={open.id} fee={open} data={loaded} today={today} client={db} inView={inView}
        show={show} onShow={(f) => setParam("show", f === "all" ? null : f)}
        tab={tab} onTab={(t) => setParam("tab", t === "order" ? "order" : null)}
        editTo={keep(`${LIST}/${encodeURIComponent(open.id)}/edit`, ["show", "tab"])}
        onChanged={async () => {
          try {
            await read();
          } catch (e) {
            setError(message(e));
          }
        }} />
    ) : <p className="cal-error" role="alert">That fee no longer exists.</p>;
  } else if (loaded && loaded.fees.length > 0 && width >= PANEL_STACK_PX) {
    panel = <p className="cal-note">Choose a fee to see who has paid, or add a new one.</p>;
  }

  return (
    <section className={editing ? "coach-page d-sub-page pay-page pay-editing" : "coach-page d-sub-page pay-page"}>
      <div className="cal-head">
        <h1>Payments</h1>
        <Breadcrumb context={loaded ? `${penceText(stillOwed)} still owed` : null} />
        <div className="cal-head-actions">
          <button type="button" className="cal-head-button" disabled={!loaded || loaded.fees.length === 0} onClick={exportCsv}>Export CSV</button>
          {/* With a form open the blue button is the form's own. */}
          {!editing && <Link className="cal-pill-button d-primary" to={keep(`${LIST}/new`, ["show", "tab"])}>New fee</Link>}
        </div>
      </div>
      <div className="pay-toolbar">
        <div className="cal-segment" role="group" aria-label="Fees">
          <button type="button" className="cal-segment-button num" aria-pressed={!showPaid} onClick={() => setParam("list", null)}>{`Still owed ${owedFees.length}`}</button>
          <button type="button" className="cal-segment-button num" aria-pressed={showPaid} onClick={() => setParam("list", "paid")}>{`All paid ${paidFees.length}`}</button>
        </div>
        {loaded && loaded.squads.length > 0 && (
          <FilterChip label="Squad" value={squad?.id ?? "all"} options={[{ id: "all", name: "All" }, ...loaded.squads.map((s) => ({ id: s.id, name: s.name }))]}
            onPick={(id) => setParam("squad", id === "all" ? null : id)} />
        )}
      </div>
      {error !== null && <LoadError what="payments" detail={error} onRetry={() => setTries((n) => n + 1)} />}
      {(!access.ready || (data === null && error === null)) && <p className="cal-note" aria-busy="true">Loading…</p>}
      {loaded && (
        <ListPanel list={list} panel={panel} panelLabel={editing ? (isNew ? "New fee" : "Edit fee") : "Fee"}
          onClose={() => navigate(keep(editing && feeId ? `${LIST}/${encodeURIComponent(feeId)}` : LIST, ["show", "tab"]))} />
      )}
    </section>
  );
}
