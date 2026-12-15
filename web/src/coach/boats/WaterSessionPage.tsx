// Port of WaterSessionView: a water session, new or to edit (CoachWaterSessionNew; decision 67): Title, Meet at, Date,
// Starts, Ends, The plan; its Boats, each opening the crewing screen and deleted with a red button (asks first); Add boat
// (saved or new); and Send, which tells each rower their boat and seat. Editing adds Delete session. The session saves by
// itself, as the app does: adding a boat, sending, Save, or leaving the screen with a title.
import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { GroupedCard } from "../../components/GroupedCard";
import { GroupedRow } from "../../components/GroupedRow";
import { SeriesChoice } from "../calendar/SeriesChoice";
import { dayText, parseDay, time as clock, dayLabel } from "../rules/calendarRules";
import { links } from "../calendar/calendarLinks";
import { announce } from "../shared/announce";
import { AddBoatDialog } from "./AddBoatDialog";
import { BoatTile } from "./BoatTile";
import { boatsSummary } from "./boatsModel";
import { useWaterSession } from "./useWaterSession";
import { useWaterSessionLeave } from "./useWaterSessionLeave";
import type { Seed } from "./useWaterSession";
import { endRange, endsAt, exampleAlert, hasTitle, sendTitle, startsAt, unsentRowers, withStart } from "./waterSessionModel";

export interface WaterSessionPageProps {
  clubId: string;
  client?: SupabaseClient;
  /** Null for a new session. */
  sessionId: string | null;
  seed?: Seed;
  /** Rowers to put at the top of crewing's picker (Compare's "Crew a boat with these"), kept when a new boat is made. */
  withIds?: string[];
  onChanged?: () => void;
  onCreated?: (id: string) => void;
  onExisting?: (id: string) => void;
  /** The boat that is open beside this page (the wide layout's brand edge). */
  openBoatId?: string | null;
  /** Where it shows: a page of its own; the Boats tab of a session, whose details are edited with the session; or a race's
   * page, with its times and plan folded (decision 130). */
  place?: "page" | "session" | "race";
  /** The boats are on the page. */
  onLoaded?: () => void;
  /** A race's outing was deleted. */
  onRemoved?: () => void;
}

const NO_SEED: Seed = { day: null, practiceId: null, eventId: null };

export function WaterSessionPage({ clubId, client, sessionId, seed = NO_SEED, withIds = [], onChanged, onCreated, onExisting, openBoatId = null, place = "page", onLoaded, onRemoved }: WaterSessionPageProps) {
  const navigate = useNavigate();
  const s = useWaterSession({ clubId, client, sessionId, seed, quiet: place !== "page", onChanged, onCreated, onExisting });
  useWaterSessionLeave(s);
  const [adding, setAdding] = useState(false);
  const [askingDelete, setAskingDelete] = useState(false);
  const [boatToDelete, setBoatToDelete] = useState<{ id: string; name: string } | null>(null);

  const told = useRef(onLoaded);
  told.current = onLoaded;
  useEffect(() => {
    if (s.loaded) told.current?.();
  }, [s.loaded]);

  const own = place === "page";
  const pageClass = own ? "coach-page pe-page" : "bt-page bt-inside";
  if (!s.loaded) {
    return (
      <section className={pageClass}>
        {own && <h1>Outing</h1>}
        {s.loadError ? (
          <div className="pe-retry">
            <p className="form-error" role="alert">{s.loadError}</p>
            <button type="button" className="pe-text-button" onClick={s.reload}>Try again</button>
          </div>
        ) : (
          <p className="form-notice" aria-busy="true">Loading…</p>
        )}
      </section>
    );
  }

  const { form, setForm } = s;
  const isNew = s.sessionId === null;
  const range = endRange(form);
  const whenText = `${dayLabel(startsAt(form))} · ${clock(startsAt(form))}–${clock(endsAt(form))}`;
  const rowers = unsentRowers(s.boats);

  async function addNew() {
    setAdding(false);
    const id = await s.ensureSaved();
    if (id) navigate(links.sessionBoat(id, null, withIds));
  }

  const deleteOuting = place !== "session" && !isNew && (
    <GroupedCard>
      <button type="button" className="grouped-button form-link-destructive" disabled={s.working} onClick={() => setAskingDelete(true)}>
        <div className="grouped-row pe-centred"><span className="grouped-row-label">Delete outing</span></div>
      </button>
    </GroupedCard>
  );
  const details = (
    <>
      <div className="pe-group">
        <GroupedCard>
          <GroupedRow label="Title">
            <input className="grouped-input" aria-label="Title" placeholder="3 × 2km at rate 28" value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </GroupedRow>
          <GroupedRow label="Meet at">
            <input className="grouped-input" aria-label="Meet at" placeholder="Boathouse, 06:45" value={form.meetAt}
              onChange={(e) => setForm({ ...form, meetAt: e.target.value })} />
          </GroupedRow>
        </GroupedCard>
      </div>

      <div className="pe-group">
        <GroupedCard>
          <GroupedRow label="Date">
            <input className="grouped-input num" type="date" aria-label="Date" value={dayText(form.day)}
              onChange={(e) => {
                const day = parseDay(e.target.value);
                if (day) setForm({ ...form, day });
              }} />
          </GroupedRow>
          <GroupedRow label="Starts">
            <input className="grouped-input num" type="time" aria-label="Starts" value={form.start}
              onChange={(e) => e.target.value && setForm(withStart(form, e.target.value))} />
          </GroupedRow>
          <GroupedRow label="Ends">
            <input className="grouped-input num" type="time" aria-label="Ends" value={form.end} min={range.min} max={range.max}
              onChange={(e) => e.target.value && setForm({ ...form, end: e.target.value })} />
          </GroupedRow>
        </GroupedCard>
      </div>

      <div className="pe-group">
        <h2 className="pe-heading">The plan</h2>
        <GroupedCard>
          <div className="ev-note-row">
            <textarea className="grouped-field ev-note" aria-label="The plan" placeholder="Pieces, rates, where to turn…" value={form.plan}
              onChange={(e) => setForm({ ...form, plan: e.target.value })} />
          </div>
        </GroupedCard>
      </div>

      <div className="pe-group">
        <button type="button" className="form-button" disabled={!s.hasUnsavedChanges || s.working} onClick={() => void s.save()}>
          {isNew ? "Save outing" : s.hasUnsavedChanges ? "Save changes" : "Saved ✓"}
        </button>
      </div>
    </>
  );
  // Who can come and has no seat, so nobody is left on the bank.
  const seated = new Set(s.boats.flatMap((b) => b.seats.map((x) => x.userId)));
  const spare = [...(s.available ?? [])].filter((id) => !seated.has(id) && s.names.has(id)).map((id) => s.names.get(id)!).sort((a, b) => a.localeCompare(b));

  return (
    <section className={pageClass}>
      {own && <div className="pe-head"><h1>Outing</h1></div>}
      {own && details}
      {place === "race" && (
        <details className="bt-details">
          <summary className="num">Times and plan · {whenText}</summary>
          {details}
          {deleteOuting}
        </details>
      )}

      <div className="bt-boats-head">
        <h2 className="pe-heading">Boats</h2>
        <span className="bt-summary num">{boatsSummary(s.boats)}</span>
      </div>
      {s.boats.length > 0 && (
        <div className="bt-boats">
          {s.boats.map((boat) => (
            <BoatTile key={boat.id} name={boat.name} setup={{ type: boat.boatType, rigging: boat.rigging, sides: boat.sides }} seats={boat.seats}
              names={s.names} footer={{ kind: "sent", sent: boat.sentAt !== null }} colour={boat.colour}
              to={links.sessionBoat(boat.sessionId, boat.id)} selected={openBoatId === boat.id} disabled={s.working}
              onDelete={() => setBoatToDelete({ id: boat.id, name: boat.name })} />
          ))}
        </div>
      )}
      {!own && s.boats.length === 0 && <p className="form-notice">No boats yet. Add one to crew it.</p>}
      {!own && spare.length > 0 && (
        <div className="bt-unseated">
          <h3 className="bt-card-sub num">{`Available, not in a boat yet · ${spare.length}`}</h3>
          <div className="pe-chips bt-chips">{spare.map((name, i) => <span key={`${name}-${i}`} className="bt-person">{name}</span>)}</div>
        </div>
      )}
      <div className="pe-group">
        <button type="button" className="bt-button" disabled={s.working}
          onClick={() => (hasTitle(form) ? setAdding(true) : s.setError("Give the outing a title first."))}>
          Add boat
        </button>
      </div>

      <div className="bt-told">
        <div className="bt-told-title">Each rower is told their boat and seat</div>
        <div className="bt-told-text num">{exampleAlert(form, s.boats)}. It’s on their Feed on the day until the session ends, and in their Calendar.</div>
      </div>

      {s.error && <p className="form-error" role="alert">{s.error}</p>}

      <div className="pe-group bt-send">
        <button type="button" className="form-button num" disabled={s.working || rowers === 0}
          onClick={() => void s.send().then((done) => {
            if (!done) return;
            if (own) navigate(links.boats);
            else announce("Boats published.");
          })}>
          {sendTitle(s.boats)}
        </button>
      </div>

      {own && deleteOuting}

      {adding && (
        <AddBoatDialog whenText={whenText} savedBoats={s.saved} boats={s.boats} names={s.names} available={s.available} cant={s.cant}
          busy={s.working} onCancel={() => setAdding(false)} onNew={() => void addNew()}
          onAdd={(boat) => {
            setAdding(false);
            void s.addSaved(boat);
          }} />
      )}
      {askingDelete && (
        <SeriesChoice title="Delete this outing?" message="Its boats go too, and come off the Feed of everyone in them."
          choices={[{ label: "Delete", destructive: true, onChoose: () => {
            setAskingDelete(false);
            void s.remove().then((done) => done && (own ? navigate(links.boats) : onRemoved?.()));
          } }]}
          dismissLabel="Cancel" onDismiss={() => setAskingDelete(false)} />
      )}
      {boatToDelete && (
        <SeriesChoice title={`Delete ${boatToDelete.name}?`} message="It comes out of the session, and off the Feed of everyone in it."
          choices={[{ label: "Delete", destructive: true, onChoose: () => {
            const id = boatToDelete.id;
            setBoatToDelete(null);
            void s.deleteBoat(id);
          } }]}
          dismissLabel="Cancel" onDismiss={() => setBoatToDelete(null)} />
      )}
    </section>
  );
}
