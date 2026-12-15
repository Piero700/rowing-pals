import { parseDay, dayLabel } from "../rules/calendarRules";
import { durationMsText } from "../rules/coachingRules";
import type { PiecesTable } from "./compareModel";

/** Pieces: the ticked rowers on the same set workouts, rep by rep (each rep's split per 500 m), newest workout first. */
export function PiecesView({ tables, tickedCount }: { tables: readonly PiecesTable[]; tickedCount: number }) {
  return (
    <section className="cmp-card cmp-section" id="cmp-pieces" aria-labelledby="cmp-pieces-title">
      <div className="cmp-section-head">
        <h2 className="cmp-section-title" id="cmp-pieces-title">Pieces · the same set erg sessions, piece by piece</h2>
      </div>
      {tickedCount === 0 ? (
        <p className="cal-note">Tick rowers in the table to see them on the same set erg sessions.</p>
      ) : tables.length === 0 ? (
        <p className="cal-note">None of the ticked rowers posted for a set erg session in this period.</p>
      ) : (
        tables.map((t) => {
          const day = parseDay(t.workout.workoutDate);
          return (
            <div key={t.workout.id} className="cmp-pieces">
              <h3 className="cmp-pieces-title">
                {t.workout.title}
                <span className="cmp-faint">{day ? ` · ${dayLabel(day)}` : ""}</span>
              </h3>
              <div className="cmp-table-scroll">
                <table className="cmp-table cmp-pieces-table">
                  <thead>
                    <tr>
                      <th scope="col" className="cmp-th cmp-th-name">Rower</th>
                      {t.columns.map((c, i) => (
                        <th key={i} scope="col" className="cmp-th"><span className="num">{t.columns.length > 1 ? `${i + 1} · ${c}` : c}</span></th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {t.rows.map((r) => (
                      <tr key={r.id} className="cmp-row">
                        <th scope="row" className="cmp-name-cell">{r.name}</th>
                        {r.posted ? (
                          r.cells.map((ms, i) => <td key={i} className="cmp-td num">{ms === null ? "—" : durationMsText(ms)}</td>)
                        ) : (
                          <td className="cmp-td cmp-faint" colSpan={t.columns.length}>Not posted</td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })
      )}
    </section>
  );
}
