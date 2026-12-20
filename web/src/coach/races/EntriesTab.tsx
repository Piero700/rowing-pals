import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { getSupabase } from "../../lib/supabase";
import { SeriesChoice } from "../calendar/SeriesChoice";
import { dayLabel, parseDay } from "../rules/calendarRules";
import { announce } from "../shared/announce";
import { countText } from "../shared/display";
import { useDialog } from "../shared/useDialog";
import {
  brText, closingSoon, entryRows, feeText, notOnFee, parsePounds, poundsInput, poundsText, remindBrLabel, remindBrLink, type EntryRow, type Tone,
} from "./raceModel";
import type { RaceDetail } from "./raceService";
import { addRaceFee, saveRaceEntry, setRaceEntriesMeta } from "./raceService";

const message = (e: unknown) => (e instanceof Error ? e.message : "");

/** The crew's category, typed in place and saved when the box is left. */
function CategoryBox({ row, onSave }: { row: EntryRow; onSave: (category: string) => Promise<void> }) {
  const [text, setText] = useState(row.category ?? "");
  useEffect(() => setText(row.category ?? ""), [row.category]);
  const save = () => {
    if (text.trim() !== (row.category ?? "")) void onSave(text.trim());
  };
  return (
    <input className="rc-category" aria-label={`Category, ${row.boat.name}`} placeholder="Add category" maxLength={40} value={text}
      onChange={(e) => setText(e.target.value)} onBlur={save}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        if (e.key === "Escape") setText(row.category ?? "");
      }} />
  );
}

/** ⋯ on an entered crew: Mark not entered. */
function EnteredMenu({ row, onUndo }: { row: EntryRow; onUndo: () => void }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: MouseEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", outside);
    wrap.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    return () => document.removeEventListener("mousedown", outside);
  }, [open]);
  return (
    <div className="rc-menu-wrap" ref={wrap}>
      <button type="button" className="rc-button rc-plain" aria-haspopup="menu" aria-expanded={open} aria-label={`More for ${row.boat.name}`}
        onClick={() => setOpen((o) => !o)}>⋯</button>
      {open && (
        <div className="cf-menu" role="menu" aria-label={row.boat.name} onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }}>
          <button type="button" role="menuitem" className="cf-menu-item" onClick={() => { setOpen(false); onUndo(); }}>Mark not entered</button>
        </div>
      )}
    </div>
  );
}

/** Add entry fee to Payments: one fee for exactly these crews, coxes included, at the fee per seat. */
function EntryFeeDialog({ raceName, people, feePerSeat, dueOn, onAdd, onClose }: {
  raceName: string; people: number; feePerSeat: number; dueOn: string | null;
  onAdd: (fee: { title: string | null; dueOn: string | null; howToPay: string | null; alert: boolean }) => Promise<void>; onClose: () => void;
}) {
  const heading = useId();
  const root = useRef<HTMLDivElement>(null);
  const [title, setTitle] = useState(`${raceName} entry`.slice(0, 80));
  const [due, setDue] = useState(dueOn ?? "");
  const [how, setHow] = useState("");
  const [alert, setAlert] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useDialog(root, onClose, { busy });
  async function add() {
    setBusy(true);
    setError(null);
    try {
      await onAdd({ title: title.trim() || null, dueOn: due || null, howToPay: how.trim() || null, alert });
      onClose();
    } catch (e) {
      setError(`Couldn’t add the fee. ${message(e)}`.trim());
      setBusy(false);
    }
  }
  return (
    <div className="pe-scrim">
      <div ref={root} className="pe-dialog cm-dialog" role="dialog" aria-modal="true" aria-labelledby={heading}>
        <div className="bt-add-head">
          <button type="button" className="pe-text-button" disabled={busy} onClick={onClose}>Cancel</button>
          <h2 id={heading}>Add entry fee to Payments</h2>
          <button type="button" className="pe-text-button pe-text-button-bold" disabled={busy || title.trim() === ""} onClick={() => void add()}>{busy ? "Adding…" : "Add fee"}</button>
        </div>
        <fieldset className="pe-fieldset rc-dialog-body" disabled={busy}>
          <div className="rc-card">
            <label className="rc-row">Title<span className="rc-value"><input aria-label="Title" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} /></span></label>
            <div className="rc-row">Each pays<span className="rc-value num">{poundsText(feePerSeat)}</span></div>
            <div className="rc-row">Who pays<span className="rc-value num">{countText(people, "person", "people")} in the crews, coxes included</span></div>
            <label className="rc-row">Due<span className="rc-value"><input type="date" aria-label="Due" value={due} onChange={(e) => setDue(e.target.value)} /></span></label>
          </div>
          <textarea className="grouped-field ev-note" aria-label="How to pay" maxLength={1000} placeholder="How to pay: bank transfer to the club account, reference your name."
            value={how} onChange={(e) => setHow(e.target.value)} />
          <label className="rc-check"><input type="checkbox" checked={alert} onChange={(e) => setAlert(e.target.checked)} />Tell them now</label>
          <p className="rc-hint num">{alert ? `${countText(people, "person", "people")} get an alert on their phone.` : "Nobody is told; they see it in their To do."} The app only keeps track of who has paid: nobody pays through it.</p>
          {error && <p className="cal-error" role="alert">{error}</p>}
        </fieldset>
      </div>
    </div>
  );
}

/** A race's Entries tab (decision 137): the crews on its Boats tab, entered or not, their category and whether anyone is
 * missing a British Rowing number; beside it the closing date, the fee per seat and the entry fee in Payments. The real
 * entry is made on British Rowing's own site: this is the checklist beside it. */
export function EntriesTab({ detail, client, today, onChanged, crewLink }: {
  detail: RaceDetail;
  client?: SupabaseClient;
  today: Date;
  onChanged: () => void;
  /** Where Crew boat opens a boat. */
  crewLink: (boatId: string, sessionId: string) => string;
}) {
  const db = () => client ?? getSupabase();
  const { race } = detail;
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const [topUp, setTopUp] = useState(false);
  const [fee, setFee] = useState(poundsInput(race.entryFeePence));
  useEffect(() => setFee(poundsInput(race.entryFeePence)), [race.entryFeePence]);
  // Typed here and saved on leaving the box or Enter: a date box reports a date for each digit of the year as it is typed.
  const [closes, setCloses] = useState(race.entriesCloseOn ?? "");
  useEffect(() => setCloses(race.entriesCloseOn ?? ""), [race.entriesCloseOn]);

  const rows = entryRows(detail.boats, detail.entries, detail.people, detail.numbers ?? new Map(), detail.rules, race.entryFeePence, detail.fleet);
  const crewed = rows.filter((r) => r.crewed);
  const entered = crewed.filter((r) => r.entered).length;
  const missing = detail.numbers === null ? [] : [...new Map(crewed.flatMap((r) => r.br.missing).map((p) => [p.id, p])).values()];
  const people = new Set(crewed.flatMap((r) => r.boat.seats.map((s) => s.userId))).size;
  const fees = feeText(detail.fee, race.entryFeePence, crewed.length);
  const newcomers = detail.fee ? notOnFee(detail.boats, detail.fee) : [];
  const soon = closingSoon(race.entriesCloseOn, today);

  async function write(what: string, run: () => Promise<unknown>, done?: string) {
    setBusy(true);
    setError(null);
    try {
      await run();
      if (done) announce(done);
      onChanged();
    } catch (e) {
      setError(`${what} ${message(e)}`.trim());
    } finally {
      setBusy(false);
    }
  }

  const setMeta = (closesOn: string | null, pence: number | null) =>
    write("Couldn’t save it.", () => setRaceEntriesMeta(db(), race.id, closesOn, pence));

  function saveFee() {
    const pence = parsePounds(fee);
    if (pence === undefined) {
      setError("Enter the fee per seat in pounds, like 12 or 12.50.");
      return;
    }
    if (pence !== race.entryFeePence) void setMeta(race.entriesCloseOn, pence);
  }

  function saveCloses() {
    const value = closes || null;
    if (value === race.entriesCloseOn) return;
    if (value !== null && !/^(19|20)\d\d-\d\d-\d\d$/.test(value)) {
      setError("Enter the day entries close.");
      return;
    }
    void setMeta(value, race.entryFeePence);
  }

  const toneOf = (t: Tone) => `rc-${t}`;

  return (
    <div className="rc-cols">
      <div className="rc-grow">
        {rows.length === 0 ? (
          <p className="form-notice">No crews yet. Crew boats on the Boats tab, then enter them here.</p>
        ) : (
          <div className="rc-scroll">
            <table className="rc-table" aria-label="Entries">
              <thead>
                <tr>
                  <th scope="col">Crew</th>
                  <th scope="col">Category</th>
                  <th scope="col">British Rowing no.</th>
                  <th scope="col">Entry</th>
                  <th scope="col" className="rc-num">Fee</th>
                  <th scope="col"><span className="coach-visually-hidden">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  if (!r.crewed) {
                    return (
                      <tr key={r.boat.id}>
                        <th scope="row" className="rc-faint">{r.boat.name}{r.hull && <span className="rc-hull"> · {r.hull}</span>}</th>
                        <td className="rc-faint">Not crewed yet</td>
                        <td />
                        <td className="rc-faint">–</td>
                        <td />
                        <td className="rc-num"><Link className="rc-button rc-plain" to={crewLink(r.boat.id, r.boat.sessionId)}>Crew boat</Link></td>
                      </tr>
                    );
                  }
                  const br = detail.numbers === null ? { text: "–", tone: "faint" as Tone } : brText(r.br);
                  return (
                    <tr key={r.boat.id}>
                      <th scope="row"><span className="rc-name">{r.boat.name}</span>{r.hull && <span className="rc-hull"> · {r.hull}</span>}</th>
                      <td><CategoryBox row={r} onSave={(c) => write("Couldn’t save the category.", () => saveRaceEntry(db(), r.boat.id, c || null, r.entered))} /></td>
                      <td className={toneOf(br.tone)} title={r.br.missing.length > 0 ? `No number: ${r.br.missing.map((p) => p.name).join(", ")}` : undefined}>{br.text}</td>
                      <td className={r.entered ? "rc-ok" : "rc-warn"}>{r.entered ? "✓ Entered" : "Not entered"}</td>
                      <td className="rc-num">{r.feePence === null ? "–" : poundsText(r.feePence)}</td>
                      <td className="rc-num">
                        {r.entered
                          ? <EnteredMenu row={r} onUndo={() => void write("Couldn’t change it.", () => saveRaceEntry(db(), r.boat.id, r.category, false), `${r.boat.name} marked not entered.`)} />
                          : <button type="button" className="rc-button" disabled={busy} onClick={() => void write("Couldn’t mark it entered.", () => saveRaceEntry(db(), r.boat.id, r.category, true), `${r.boat.name} entered.`)}>Mark entered</button>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="rc-actions">
          {missing.length > 0 && (
            <a className="rc-button" target="_blank" rel="noopener noreferrer" href={remindBrLink(missing.map((p) => p.name), race.name)}>{remindBrLabel(missing.map((p) => p.name))}</a>
          )}
          {detail.isAdmin && !detail.fee && people > 0 && (
            <button type="button" className="rc-button" disabled={busy || race.entryFeePence === null}
              aria-describedby={race.entryFeePence === null ? "rc-fee-first" : undefined} onClick={() => setAdding(true)}>Add entry fee to Payments</button>
          )}
          {detail.isAdmin && !detail.fee && people > 0 && race.entryFeePence === null && (
            <span id="rc-fee-first" className="rc-hint">Set the fee per seat first.</span>
          )}
          {detail.isAdmin && detail.fee && newcomers.length > 0 && (
            <button type="button" className="rc-button num" disabled={busy} onClick={() => setTopUp(true)}>Add {countText(newcomers.length, "new rower")} to the entry fee</button>
          )}
        </div>
        {error && <p className="cal-error" role="alert">{error}</p>}
      </div>
      <aside className="rc-panel" aria-label="Entries">
        <h2>Entries</h2>
        <div className="rc-stats">
          <div className="rc-stat"><b>{entered}</b><span>Entered</span></div>
          <div className="rc-stat"><b>{crewed.length - entered}</b><span>Not entered</span></div>
        </div>
        <div className="rc-card">
          <label className="rc-row">Entries close
            <span className="rc-value">
              <input type="date" aria-label="Entries close" className={soon && entered < crewed.length ? "rc-warn" : undefined} value={closes}
                onChange={(e) => setCloses(e.target.value)} onBlur={saveCloses}
                onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} />
            </span>
          </label>
          <label className="rc-row">Fee per seat
            <span className="rc-value">£<input className="rc-pounds" inputMode="decimal" aria-label="Fee per seat" placeholder="0" value={fee} disabled={busy}
              onChange={(e) => setFee(e.target.value)} onBlur={saveFee} onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} /></span>
          </label>
          <div className="rc-row">Entry fees
            <span className={`rc-value ${toneOf(fees.tone)}`}>
              {detail.isAdmin && detail.fee ? <Link to={`/payments/${detail.fee.id}`}>{fees.text}</Link> : fees.text}
            </span>
          </div>
        </div>
        {race.entriesCloseOn && <p className="rc-hint num">Entries close {dayLabel(parseDay(race.entriesCloseOn) ?? today)}. It comes up in Needs doing two weeks before.</p>}
        <p className="rc-hint">Rowers add their own British Rowing number on their phone. It stays on their page for every race after this one.</p>
      </aside>
      {adding && race.entryFeePence !== null && (
        <EntryFeeDialog raceName={race.name} people={people} feePerSeat={race.entryFeePence} dueOn={race.entriesCloseOn}
          onClose={() => setAdding(false)}
          onAdd={async (f) => {
            await addRaceFee(db(), race.id, f);
            announce(`Entry fee added to Payments for ${countText(people, "person", "people")}.`);
            onChanged();
          }} />
      )}
      {topUp && (
        <SeriesChoice title={`Add ${countText(newcomers.length, "rower")} to the entry fee?`}
          message={`${newcomers.map((id) => detail.people.get(id)?.name ?? "Someone").join(", ")} ${newcomers.length === 1 ? "has" : "have"} been crewed since the fee was added.`}
          choices={[
            { label: "Add and tell them", summary: `${countText(newcomers.length, "person", "people")} get an alert.`, onChoose: () => { setTopUp(false); void write("Couldn’t add them.", () => addRaceFee(db(), race.id, { title: null, dueOn: null, howToPay: null, alert: true }), "Added to the entry fee."); } },
            { label: "Add without telling them", onChoose: () => { setTopUp(false); void write("Couldn’t add them.", () => addRaceFee(db(), race.id, { title: null, dueOn: null, howToPay: null, alert: false }), "Added to the entry fee."); } },
          ]}
          dismissLabel="Not now" onDismiss={() => setTopUp(false)} />
      )}
    </div>
  );
}
