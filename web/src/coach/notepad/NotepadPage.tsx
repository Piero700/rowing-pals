// Port of NotepadView (CoachNotepad, decision 96): one set workout's notepad. The workout, the Scores table, the text boxes
// and tables a coach added, Add text / Add table, and Notes at the bottom. Choosing a box opens the entry bar. Every coach
// in the club sees and edits the same page; nothing on it counts for anyone's volume, pieces or PBs. Typing is the way in
// on the web: scanning a monitor stays in the iPhone app, and the scores scanned there show here.
import type { SupabaseClient } from "@supabase/supabase-js";
import { useState } from "react";
import { Link } from "react-router-dom";
import { links } from "../calendar/calendarLinks";
import * as rules from "../rules/notepadRules";
import { rateText, restText, whenText } from "../rules/workoutRules";
import { useUnsavedGuard } from "../shared/useUnsavedGuard";
import { ErgOrderDialog } from "./ErgOrderDialog";
import { NotesSection, TableBlock, TextBlock } from "./NotepadBlocks";
import { NotepadEntryBar } from "./NotepadEntryBar";
import { ScoresTable, SummaryTable, TestTable } from "./NotepadScores";
import { useNotepad, type Notepad } from "./useNotepad";

export function NotepadPage({ workoutId, clubId, client }: { workoutId: string; clubId: string; client?: SupabaseClient }) {
  const np = useNotepad(workoutId, clubId, client);
  const [ordering, setOrdering] = useState(false);
  const [everyPiece, setEveryPiece] = useState(false);
  useUnsavedGuard(np.dirty);
  const workout = np.workout;

  return (
    <section className="coach-page np-page">
      <div className="pe-head">
        <Link className="pe-back" to={links.workouts}>‹ Workouts</Link>
        <h1>Notepad</h1>
        {np.rowers.length > 0 && <button type="button" className="cal-pill-button" onClick={() => setOrdering(true)}>Erg order</button>}
      </div>
      {np.loadError && (
        <div className="pe-retry">
          <p className="form-error" role="alert">{np.loadError}</p>
          <button type="button" className="cal-pill-button" onClick={np.retry}>Try again</button>
        </div>
      )}
      {!workout && !np.loadError && <p className="form-notice" aria-busy="true">Loading…</p>}
      {workout && (
        <>
          <div className="np-summary">
            <div className="np-summary-title">
              <h2 className="wk-title num">{workout.title}</h2>
              {np.test && <span className="wk-chip">Test</span>}
            </div>
            <p className="np-meta num">{summaryLine(np)}</p>
          </div>

          {np.isTestPage ? (
            <TestTable np={np} />
          ) : np.hasManyPieces ? (
            <>
              <div className="pe-chips np-modes" role="group" aria-label="Show">
                <button type="button" className="cmp-seg" aria-pressed={!everyPiece} onClick={() => setEveryPiece(false)}>Summary</button>
                <button type="button" className="cmp-seg" aria-pressed={everyPiece} onClick={() => setEveryPiece(true)}>Every piece</button>
              </div>
              {everyPiece ? <ScoresTable np={np} everyPiece /> : <SummaryTable np={np} />}
            </>
          ) : (
            <ScoresTable np={np} />
          )}

          {np.blocks.map((block) => {
            const change = (b: rules.NotepadBlock) => np.setBlocks((all) => all.map((x) => (x.id === b.id ? b : x)));
            const remove = () => np.setBlocks((all) => all.filter((x) => x.id !== block.id));
            return block.kind === "text"
              ? <TextBlock key={block.id} block={block} onChange={change} onRemove={remove} />
              : <TableBlock key={block.id} block={block} onChange={change} onRemove={remove} />;
          })}

          <div className="np-add">
            <button type="button" className="cal-pill-button" disabled={!rules.canAddBlock(np.blocks)}
              onClick={() => np.setBlocks((all) => (rules.canAddBlock(all) ? [...all, rules.newText()] : all))}>Add text</button>
            <button type="button" className="cal-pill-button" disabled={!rules.canAddBlock(np.blocks)}
              onClick={() => np.setBlocks((all) => (rules.canAddBlock(all) ? [...all, rules.newTable()] : all))}>Add table</button>
          </div>

          <NotesSection notes={np.notes} onChange={np.setNotes} />
          {np.error && !np.selection && <p className="form-error" role="alert">{np.error}</p>}
          <NotepadEntryBar np={np} />
        </>
      )}
      {ordering && <ErgOrderDialog rowers={np.rowers} onMove={np.moveRower} onClose={() => setOrdering(false)} />}
    </section>
  );
}

/** "Tue 4 Nov · 17:30 · Senior men · rate 26–28", or for a test the number of rowers. */
function summaryLine(np: Notepad): string {
  const workout = np.workout;
  if (!workout) return "";
  const parts = [whenText(workout)];
  if (np.audienceText !== "") parts.push(np.audienceText);
  if (np.isTestPage) {
    parts.push(np.rowers.length === 1 ? "1 rower" : `${np.rowers.length} rowers`);
  } else {
    const rest = restText(workout.pieces ?? []);
    if (rest !== null) parts.push(`rest ${rest}`);
    const rate = rateText(workout.pieces ?? []);
    if (rate !== null) parts.push(`rate ${rate}`);
  }
  return parts.join(" · ");
}
