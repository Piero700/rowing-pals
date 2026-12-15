// Port of CrewBoatView (CoachBoatEdit; decisions 67, 70, 87, 88, 114, 118), laid out for a big screen: the boat drawn
// across the top, to scale, with a button under each seat in two staggered rows; beneath it the boat's details on the
// left and the picker of rowers always open on the right, so a whole eight is crewed without scrolling. Tap a seat, then
// a rower (the next empty seat is chosen); hold and drag a seat onto another to swap. Crewing does not save by itself:
// Save boat does, and leaving with changes asks.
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
import { fittedPointsPerMetre } from "../rules/crewRules";
import { setupOf } from "../rules/crewPicker";
import { useWide } from "../shell/useWide";
import { BOAT_TYPE_HINT, Hint, RIGGING_HINT } from "../shared/Hint";
import { useUnsavedGuard } from "../shared/useUnsavedGuard";
import { clickOrTap } from "../shared/display";
import { useVersion } from "../version/VersionContext";
import { BOAT, RACE } from "../tokens";
import { ColourPicker } from "./ColourPicker";
import { CrewPicker } from "./CrewPicker";
import { RaceBoat } from "./drawing/RaceBoat";
import { raceBoatLayout } from "./drawing/raceBoatLayout";
import { SidewaysBoatStrip } from "./drawing/SidewaysBoatStrip";
import { useCrewBoat } from "./useCrewBoat";
import type { CrewMode } from "./useCrewBoat";
import { useSeatDrag } from "./useSeatDrag";

export interface CrewBoatPageProps {
  clubId: string;
  client?: SupabaseClient;
  mode: CrewMode;
  /** Rowers to put at the top of the picker (Compare's "Crew a boat with these"). */
  withIds?: readonly string[];
  now?: Date;
  runner?: PredictionRunner;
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

export function CrewBoatPage({ clubId, client, mode, withIds, now, runner, onFinished }: CrewBoatPageProps): ReactElement {
  const navigate = useNavigate();
  const wide = useWide();
  const isNew = useVersion().version === "new";
  const c = useCrewBoat({ clubId, client, mode, withIds, now, runner });
  const [asking, setAsking] = useState(false);
  const inner = useWidth<HTMLDivElement>();
  useUnsavedGuard(c.dirty);

  // Back to the session (or the list) once saved or deleted. Waiting for the render that clears `dirty` keeps the leave guard quiet.
  const back = mode.kind === "session" ? links.waterSession(mode.sessionId) : links.boats;
  useEffect(() => {
    if (!c.finished) return;
    onFinished?.();
    navigate(back);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c.finished]);

  const drag = useSeatDrag({ canDrag: (seat) => c.crew.seats.has(seat), onSwap: c.swap });

  const { crew } = c;
  const { type } = crew;
  const setup = setupOf(crew);
  const sweep = !isSculling(type);
  const heading = c.isSessionBoat ? "Boat" : "Saved boat";

  if (!c.loaded) {
    return (
      <section className="coach-page pe-page cb-page">
        <h1>{heading}</h1>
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
  const layout = raceBoatLayout({ type, pointsPerMetre, crewing: true, hasTimes: c.times.size > 0 });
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
              aria-label={`Move ${seatName(seat, type).toLowerCase()}'s oar to ${to} side`}
              style={{ left: pin.x - RACE.flipButtonBack * l.geometry.ppm - BOAT.minTap / 2, top: pin.y - BOAT.minTap / 2, width: BOAT.minTap, height: BOAT.minTap }}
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
              onSeatTap={c.selectSeat} notes={c.notes} seatProps={drag.bind} overlay={flipButtons}
            />
          )}
        </SidewaysBoatStrip>
      </div>
      {sweep && <p className="form-notice">Stroke side’s oars are above the boat, bow side’s below.</p>}
      <p className="form-notice">{clickOrTap(isNew, "Click", "Tap")} a seat, then a rower. Hold and drag a rower to swap seats. Rowers set their side in their profile.</p>
    </div>
  );

  const nameCard = (
    <div className="pe-group">
      <GroupedCard>
        <GroupedRow label="Boat name">
          <input className="grouped-input" aria-label="Boat name" placeholder="M1 four" value={c.form.name} onChange={(e) => c.setName(e.target.value)} />
        </GroupedRow>
      </GroupedCard>
    </div>
  );

  const typeRow = (
    <div className="pe-group">
      <h2 className="pe-heading">Boat type</h2>
      {isNew && <Hint text={BOAT_TYPE_HINT} />}
      <div className="cb-types" role="group" aria-label="Boat type">
        {BOAT_TYPES.map((t) => (
          <button key={t} type="button" className="pe-chip num" aria-pressed={type === t} onClick={() => c.setType(t)}>{label(t)}</button>
        ))}
      </div>
    </div>
  );

  const riggingRow = sweep ? (
    <div className="pe-group">
      <h2 className="pe-heading">Rigging</h2>
      {isNew && <Hint text={RIGGING_HINT} />}
      <div className="pe-segments cb-segments" role="radiogroup" aria-label="Rigging">
        {RIGGINGS.map((r) => (
          <button key={r} type="button" role="radio" aria-checked={crew.rigging === r} className="pe-segment" onClick={() => c.setRigging(r)}>
            {RIGGING_LABELS[r]}
          </button>
        ))}
      </div>
      <p className="form-notice">
        {crew.rigging === "custom"
          ? `Custom: ${clickOrTap(isNew, "click", "tap")} ⇄ beside an oar to put it on the other side — for a bucket rig or any staggered setup.`
          : "Stroke-rigged: the stroke’s oar is on stroke side, then the seats alternate. Bow-rigged is the other way round."}
      </p>
    </div>
  ) : null;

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
      title={c.pickerTitle} caption={c.caption} candidates={c.candidates} note={c.note}
      canEmpty={crew.selectedSeat !== null && crew.seats.has(crew.selectedSeat)}
      seatTitleOf={(seat) => seatTitle(seat, type)} onChoose={c.choose} onEmpty={c.emptySeat}
    />
    {c.predictionsError !== null && <p className="form-notice">Predicted times aren’t available.</p>}
    {c.rosterFailed && <p className="form-notice">Predicted times couldn’t be loaded.</p>}
    </>
  );

  const tail = (
    <>
      {c.isSessionBoat && (
        <div className="pe-group">
          <GroupedCard>
            <GroupedRow label="Keep in Saved boats">
              <input className="pe-toggle" type="checkbox" aria-label="Keep in Saved boats" checked={c.form.keepSaved}
                onChange={(e) => c.setKeepSaved(e.target.checked)} />
            </GroupedRow>
          </GroupedCard>
          <p className="form-notice">Add this crew to later sessions {clickOrTap(isNew, "in one click", "in a tap")}.</p>
        </div>
      )}
      {c.error && <p className="form-error" role="alert">{c.error}</p>}
      <div className="pe-group">
        <button type="button" className={isNew ? "form-button d-primary" : "form-button"} disabled={c.saving || c.problem !== null} onClick={() => void c.save()}>Save boat</button>
        {c.problem !== null && <p className="form-notice">{c.problem}</p>}
      </div>
      {!c.isNew && (
        <GroupedCard>
          <button type="button" className="grouped-button form-link-destructive" disabled={c.saving} onClick={() => setAsking(true)}>
            <div className="grouped-row pe-centred"><span className="grouped-row-label">Delete boat</span></div>
          </button>
        </GroupedCard>
      )}
    </>
  );

  const ghost = drag.drag ? c.names.get(drag.drag.seat) : undefined;
  const dialogName = c.form.name.trim() === "" ? "this boat" : c.form.name;

  // Wide: the boat across the top, then the details beside the picker. Narrow: the phone's order, the picker once a seat is chosen.
  const body = wide ? (
    <>
      {crewCard}
      <div className="cb-columns">
        <div className="cb-details">{nameCard}{typeRow}{riggingRow}{colourRow}{tail}</div>
        <div className="cb-side">{picker}</div>
      </div>
    </>
  ) : (
    <>
      {nameCard}{typeRow}{riggingRow}{colourRow}
      <h2 className="pe-heading">Crew</h2>
      {crewCard}
      {c.pickerTitle !== null && picker}
      {tail}
    </>
  );

  return (
    <section className="coach-page pe-page cb-page">
      <div className="pe-head">
        <h1>{heading}</h1>
      </div>
      {mode.kind === "session" && <Link className="pe-back" to={links.waterSession(mode.sessionId)}>‹ Water session</Link>}
      {body}
      {ghost !== undefined && drag.drag && (
        <div className="cb-ghost" aria-hidden="true" style={{ left: drag.drag.x, top: drag.drag.y }}>{ghost}</div>
      )}
      {asking && (
        <SeriesChoice
          title={`Delete ${dialogName}?`}
          message={c.isSessionBoat
            ? "It comes out of this session, and off the Feed of everyone in it."
            : "It comes out of Saved boats. Sessions it was added to keep their boats."}
          choices={[{ label: "Delete", destructive: true, onChoose: () => { setAsking(false); void c.remove(); } }]}
          dismissLabel="Cancel" onDismiss={() => setAsking(false)}
        />
      )}
    </section>
  );
}
