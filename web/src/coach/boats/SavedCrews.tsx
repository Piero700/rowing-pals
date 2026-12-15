// The saved crews beside a new boat (decision 130): each checked against who can come ("All 4 available", "Lucy can’t make
// it: swap them after adding", "Joe is already in M1 four"), and Use. One already in the session isn't offered again.
import { crewLine, savedBoatCheck } from "../rules/boatRules";
import { label } from "../rules/boatType";
import type { SavedBoatRecord } from "./boatService";

export function SavedCrews({ crews, names, available, cant, inBoat, busy, onUse }: {
  crews: readonly SavedBoatRecord[];
  names: ReadonlyMap<string, string>;
  /** Who said they can go; null with no session or race to check against. */
  available: ReadonlySet<string> | null;
  cant: ReadonlyMap<string, string | null>;
  /** Who is in which boat of the session already. */
  inBoat: ReadonlyMap<string, string>;
  busy: boolean;
  onUse: (crew: SavedBoatRecord) => void;
}) {
  const missing = new Set(cant.keys());
  return (
    <div className="pe-group">
      <h2 className="pe-heading">Saved crews</h2>
      <ul className="cb-crews">
        {crews.map((crew) => {
          const check = savedBoatCheck(crew, names, available, missing, inBoat);
          return (
            <li key={crew.id} className="cb-crew-row">
              <span className="cb-crew-text">
                <span className="cb-crew-name">{crew.name} <span className="cb-crew-type num">{label(crew.boatType)}</span></span>
                <span className="cb-crew-line">{crewLine(crew.seats, names)}</span>
                <span className={check.isProblem ? "cb-crew-check cb-crew-problem num" : "cb-crew-check num"}>{check.text}</span>
              </span>
              <button type="button" className="cal-head-button" disabled={busy} aria-label={`Use ${crew.name}`} onClick={() => onUse(crew)}>Use</button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
