// Port of CrewBoatView (CoachBoatEdit; decisions 67, 70, 87, 88, 114, 118, 130), laid out for a big screen: the boat drawn
// across the top, to scale, each seat a button on the hull and each name on a tag joined to it; beneath it the boat's
// details and the saved crews on the left and everyone invited on the right, so a whole eight is crewed without
// scrolling. Click a seat, then a rower (the next empty seat is chosen); hold and drag a seat onto another to swap.
// Crewing does not save by itself: Save boat does, and leaving with changes asks.
import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ReactElement, ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { GroupedCard } from "../../components/GroupedCard";
import { GroupedRow } from "../../components/GroupedRow";
import { links } from "../calendar/calendarLinks";
import { SeriesChoice } from "../calendar/SeriesChoice";
import type { PredictionRunner } from "../predictions/usePredictions";
import { seatName, seatTitle, side } from "../rules/boatRules";
import { BOAT_TYPES, RIGGING_LABELS, isSculling, label, rowers } from "../rules/boatType";
import type { Rigging } from "../rules/boatType";
import { boatTitle } from "../rules/boatRules";
import { fittedPointsPerMetre } from "../rules/crewRules";
import { setupOf } from "../rules/crewPicker";
import { useWide } from "../shell/useWide";
import { BOAT_TYPE_HINT, InfoTip, RIGGING_HINT } from "../shared/InfoTip";
import { useUnsavedGuard } from "../shared/useUnsavedGuard";
import { BOAT, RACE } from "../tokens";
import { ColourPicker } from "./ColourPicker";
import { CrewPicker } from "./CrewPicker";
import { announce } from "../shared/announce";
import { PUBLISH_LABELS } from "./waterSessionModel";
import { SavedCrews } from "./SavedCrews";
import type { SavedBoatRecord } from "./boatService";
import { RaceBoat } from "./drawing/RaceBoat";
import { raceBoatLayout } from "./drawing/raceBoatLayout";
import { SidewaysBoatStrip } from "./drawing/SidewaysBoatStrip";
import { useCrewBoat } from "./useCrewBoat";
import type { CrewMode } from "./useCrewBoat";
import { useSeatDrag } from "./useSeatDrag";
import { FleetBoatPicker } from "../fleet/FleetBoatPicker";
import { outFlag } from "../fleet/fleetRules";
import { useFleetItems } from "../fleet/useFleetItems";

export interface CrewBoatPageProps {
  clubId: string;
  client?: SupabaseClient;
  mode: CrewMode;
  /** Rowers to put at the top of the picker (Rowers' "Crew a boat"). */
  withIds?: readonly string[];
  now?: Date;
  runner?: PredictionRunner;
  /** Inside its session's or race's own page (decision 130): no page frame or heading of its own level. */
  inside?: boolean;
  /** Where it goes once saved or deleted; the outing or the saved crews by default. */
  back?: string;
  /** A boat's address, to open the one a saved crew was added as. */
  boatLink?: (boatId: string) => string;
  /** The boat was saved or deleted: the Boats list reads again. */
  onFinished?: () => void;
}

const RIGGINGS: Rigging[] = ["stroke", "bow", "custom"];

/** The width of an element, kept up to date (0 until measured, and where the browser has no ResizeObserver). */
function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const read = () => setWidth(el.clientWidth);
    read();
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(read);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return { ref, width };
}

export function CrewBoatPage({ clubId, client, mode, withIds, now, runner, inside = false, back: backTo, boatLink, onFinished }: CrewBoatPageProps): ReactElement {
  const navigate = useNavigate();
  const wide = useWide();
  const c = useCrewBoat({ clubId, client, mode, withIds, now, runner });
  const [asking, setAsking] = useState(false);
  const [swapping, setSwapping] = useState<SavedBoatRecord | null>(null);
  const inner = useWidth<HTMLDivElement>();
  const fleetItems = useFleetItems(clubId, client);
  useUnsavedGuard(c.dirty);

  // Back to the session (or the list) once saved or deleted. Waiting for the render that clears `dirty` keeps the leave guard quiet.
  const back = backTo ?? (mode.kind === "session" ? links.waterSession(mode.sessionId) : links.savedCrews);
  useEffect(() => {
    if (!c.finished) return;
    onFinished?.();
    if (c.added !== null && mode.kind === "session") navigate(boatLink ? boatLink(c.added) : links.sessionBoat(mode.sessionId, c.added), { replace: true });
    // In place of this page, so the browser's Back doesn't open a deleted boat.
    else navigate(back, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c.finished]);
  // On its session's page the boat comes up to the top, so the rowers are in sight under it.
  const page = useRef<HTMLElement>(null);
  useEffect(() => {
    if (inside && c.loaded) page.current?.scrollIntoView?.({ block: "start" });
  }, [inside, c.loaded]);

  // Choosing a rower moves on to the next empty seat: said aloud, as the picker keeps the focus.
  const said = useRef<string | null>(null);
  useEffect(() => {
    if (!c.loaded || c.pickerTitle === said.current) return;
    if (said.current !== null && c.pickerTitle !== null) announce(`${c.pickerTitle}.`);
    said.current = c.pickerTitle;
  }, [c.loaded, c.pickerTitle]);

  const drag = useSeatDrag({ canDrag: (seat) => c.crew.seats.has(seat), onSwap: c.swap });

  const { crew } = c;
  const { type } = crew;
  const setup = setupOf(crew);
  const sweep = !isSculling(type);
  const heading = c.isSessionBoat ? "Boat" : "Saved crew";
  const pageClass = inside ? "bt-page bt-inside cb-page" : "coach-page pe-page cb-page";
  const Title = inside ? "h2" : "h1";

  if (!c.loaded) {
    return (
      <section className={pageClass}>
        <Title className="cb-title">{heading}</Title>
        {c.loadError ? (
          <div className="pe-retry">
            <p className="form-error" role="alert">{c.loadError}</p>
            <button type="button" className="pe-text-button" onClick={c.reload}>Try again</button>
          </div>
        ) : (
          <p className="form-notice" aria-busy="true">Loading…</p>
        )}
      </section>
    );
  }

  // On a wide window the boat is drawn bigger to fill its card; an eight that still doesn't fit scrolls, as on the phone.
  const pointsPerMetre = wide && inner.width > 0 ? fittedPointsPerMetre(inner.width, type) : undefined;
  const layout = raceBoatLayout({ type, pointsPerMetre, crewing: true });
  const centreOn = layout.centreOfSeat(crew.selectedSeat ?? layout.seatsSternToBow[0] ?? 0);

  const flipButtons = (l: ReturnType<typeof raceBoatLayout>): ReactNode =>
    crew.rigging === "custom" && sweep
      ? Array.from({ length: rowers(type) }, (_, i) => i + 1).map((seat) => {
          const up = side(seat, setup) === "stroke";
          const pin = l.pin(seat, up);
          if (!pin) return null;
          const to = up ? "bow" : "stroke";
          return (
            <button
              key={`flip${seat}`} type="button" className="cb-flip"
              aria-label={`Move ${seatName(seat, type).toLowerCase()}’s oar to ${to} side`}
              // Beside the oar, and clear of the seat's own button.
              style={{ left: pin.x - RACE.flipButtonBack * l.geometry.ppm - BOAT.minTap / 2, top: l.geometry.centreY + (up ? -1 : 1) * Math.max(l.geometry.pinOffset, BOAT.minTap) - BOAT.minTap / 2, width: BOAT.minTap, height: BOAT.minTap }}
              onClick={() => c.flip(seat)}
            >
              <span className="cb-flip-dot" aria-hidden="true">⇄</span>
            </button>
          );
        })
      : null;

  const crewCard = (
    <div className="cb-crew">
      <div ref={inner.ref} className="cb-crew-inner">
        <SidewaysBoatStrip centreOn={centreOn}>
          {(width) => (
            <RaceBoat
              boat={{ setup, names: c.names, colour: c.form.colour, times: c.times }}
              crewing pointsPerMetre={pointsPerMetre} minWidth={width} selectedSeat={crew.selectedSeat}
              onSeatTap={c.selectSeat} notes={c.notes} marks={c.marks} seatProps={drag.bind} overlay={flipButtons}
            />
          )}
        </SidewaysBoatStrip>
      </div>
      {c.marks.size > 0 && (
        <p className="form-notice">{[...new Set(c.marks.values())].map((m) => (m === "none" ? "? hasn’t answered yet" : "✕ said they can’t make it")).join(" · ")}</p>
      )}
      {c.notes.size > 0 && (
        <p className="form-notice">{[...c.notes].sort(([a], [b]) => b - a).map(([seat, note]) => `${c.names.get(seat)} at ${seatTitle(seat, type).toLowerCase()}: ${note.toLowerCase()}`).join(" · ")}</p>
      )}
      <p className="form-notice">Click a seat, then a rower. Hold and drag a rower to swap seats. Rowers set their side in their profile.{sweep && " Stroke side’s oars are above the boat, bow side’s below."}</p>
    </div>
  );

  const nameCard = (
    <div className="pe-group">
      <GroupedCard>
        <GroupedRow label="Boat name">
          <input className="grouped-input" aria-label="Boat name" placeholder={c.isSessionBoat ? c.spareName : "For example, M1 four"} maxLength={40} value={c.form.name} onChange={(e) => c.setName(e.target.value)} />
        </GroupedRow>
      </GroupedCard>
    </div>
  );

  const typeRow = (
    <div className="pe-group">
      <div className="d-info-head">
        <h2 className="pe-heading">Boat type</h2>
        <div className="cb-types" role="group" aria-label="Boat type">
          {BOAT_TYPES.map((t) => (
            <button key={t} type="button" className="pe-chip num" aria-pressed={type === t} onClick={() => c.setType(t)}>{label(t)}</button>
          ))}
        </div>
        <InfoTip about="boat type" text={BOAT_TYPE_HINT} />
      </div>
    </div>
  );

  const riggingRow = sweep ? (
    <div className="pe-group">
      <div className="d-info-head"><h2 className="pe-heading">Rigging</h2><InfoTip about="rigging" text={RIGGING_HINT} /></div>
      <div className="pe-segments cb-segments" role="radiogroup" aria-label="Rigging">
        {RIGGINGS.map((r) => (
          <button key={r} type="button" role="radio" aria-checked={crew.rigging === r} className="pe-segment" onClick={() => c.setRigging(r)}>
            {RIGGING_LABELS[r]}
          </button>
        ))}
      </div>
      <p className="form-notice">
        {crew.rigging === "custom"
          ? `Custom: click ⇄ beside an oar to put it on the other side — for a bucket rig or any staggered setup.`
          : "Stroke-rigged: the stroke’s oar is on stroke side, then the seats alternate. Bow-rigged is the other way round."}
      </p>
    </div>
  ) : null;

  const fleetRow = <FleetBoatPicker items={fleetItems} type={type} value={c.form.fleetItemId} onChange={c.setFleetItem} />;
  const flag = outFlag(c.form.fleetItemId, fleetItems);

  const colourRow = (
    <div className="pe-group">
      <h2 className="pe-heading">Colour</h2>
      <ColourPicker colour={c.form.colour} onChange={c.setColour} />
      <p className="form-notice">Colour a boat to pick it out at a glance. Its crew see it on their Feed too.</p>
    </div>
  );

  const picker = (
    <>
    <CrewPicker
      title={c.pickerTitle} caption={c.caption} candidates={c.candidates} sort={c.sort} onSort={c.setSort} hideCant={c.hideCant} onHideCant={c.setHideCant}
      canEmpty={crew.selectedSeat !== null && crew.seats.has(crew.selectedSeat)}
      seatTitleOf={(seat) => seatTitle(seat, type)} onChoose={c.choose} onEmpty={c.emptySeat}
    />
    {c.predictionsError !== null && <p className="form-notice">Predicted times aren’t available.</p>}
    {c.rosterFailed && <p className="form-notice">Predicted times couldn’t be loaded.</p>}
    </>
  );

  const crews = c.isNew && c.savedCrews.length > 0 && (
    <SavedCrews crews={c.savedCrews} names={c.memberNames} available={c.available} cant={c.cant} inBoat={c.otherBoats} busy={c.saving}
      onUse={(saved) => (c.dirty ? setSwapping(saved) : void c.addCrew(saved))} />
  );

  // A saved crew's own boat: nothing to keep until something changes.
  const keptAlready = c.fromCrew && !c.dirty;
  const unnamed = c.form.name.trim() === "";
  const keep = c.isSessionBoat && (
    <div className="pe-group">
      <button type="button" className="bt-button" disabled={c.saving || keptAlready || unnamed} onClick={() => void c.save(true)}>
        {keptAlready ? "Saved as a crew ✓" : c.fromCrew ? "Update saved crew" : "Save as crew"}
      </button>
      <p className="form-notice">{keptAlready ? "Use it in later outings from Saved crews." : unnamed ? "Name the boat to keep its crew for later outings." : c.fromCrew
        ? "Saves the boat and changes the saved crew to match. Save boat leaves the saved crew as it was."
        : "Saves the boat and keeps its crew, to use in later outings."}</p>
    </div>
  );

  const remove = !c.isNew && (
    <GroupedCard>
      <button type="button" className="grouped-button form-link-destructive" disabled={c.saving} onClick={() => setAsking(true)}>
        <div className="grouped-row pe-centred"><span className="grouped-row-label">{c.isSessionBoat ? "Delete boat" : "Delete saved crew"}</span></div>
      </button>
    </GroupedCard>
  );

  const ghost = drag.drag ? c.names.get(drag.drag.seat) : undefined;
  const dialogName = c.form.name.trim() === "" ? (c.isSessionBoat ? "this boat" : "this crew") : c.form.name;

  // Quickest first: the type, the boat, who sits in it, and the rest under or beside them. Narrow: the rowers only once a
  // seat is chosen, right under the boat.
  const body = (
    <>
      {typeRow}
      {crewCard}
      <div className="cb-columns">
        <div className="cb-details">{crews}{nameCard}{fleetRow}{riggingRow}{colourRow}{keep}{remove}</div>
        {(wide || c.pickerTitle !== null) && <div className="cb-side">{picker}</div>}
      </div>
    </>
  );

  return (
    <section ref={page} className={pageClass}>
      {mode.kind === "session" && <Link className="pe-back" to={back}>{inside ? "‹ Boats" : "‹ Outing"}</Link>}
      <div className="cb-head">
        <Title className="cb-title">{c.isSessionBoat ? boatTitle(c.form.name, type) : `Saved crew · ${boatTitle(c.form.name, type)}`}</Title>
        {c.published && <span className={`bt-sent${c.published === "published" ? " bt-sent-yes" : ""}`}>{PUBLISH_LABELS[c.published]}</span>}
        {flag && <span className="fl-flag">{flag}</span>}
        <button type="button" className="cal-pill-button d-primary" disabled={c.saving || c.problem !== null} onClick={() => void c.save()}>
          {c.isSessionBoat ? "Save boat" : "Save crew"}
        </button>
      </div>
      {c.problem !== null && <p className="form-notice">{c.problem}</p>}
      {c.error && <p className="form-error" role="alert">{c.error}</p>}
      {body}
      {ghost !== undefined && drag.drag && (
        <div className="cb-ghost" aria-hidden="true" style={{ left: drag.drag.x, top: drag.drag.y }}>{ghost}</div>
      )}
      {asking && (
        <SeriesChoice
          title={`Delete ${dialogName}?`}
          message={c.isSessionBoat
            ? "It comes out of this outing, and off the Feed of everyone in it."
            : "It comes out of Saved crews. Outings it was used in keep their boats."}
          choices={[{ label: "Delete", destructive: true, onChoose: () => { setAsking(false); void c.remove(); } }]}
          dismissLabel="Cancel" onDismiss={() => setAsking(false)}
        />
      )}
      {swapping && (
        <SeriesChoice
          title={`Use ${swapping.name} instead?`} message="What you’ve done to this new boat is dropped."
          choices={[{ label: `Use ${swapping.name}`, destructive: false, onChoose: () => { const crew = swapping; setSwapping(null); void c.addCrew(crew); } }]}
          dismissLabel="Cancel" onDismiss={() => setSwapping(null)}
        />
      )}
    </section>
  );
}
