// The blocks a coach adds to the notepad (NotepadTextBlockView, NotepadTableBlockView, NotepadNotesSection; decision 96): a
// text box, a table with a name, headings and rows (+ Row, + Column up to five, ✕ to take it off), and Notes, always last.
import * as rules from "../rules/notepadRules";
import type { NotepadBlock } from "../rules/notepadRules";

export function TextBlock({ block, onChange, onRemove }: { block: NotepadBlock; onChange: (b: NotepadBlock) => void; onRemove: () => void }) {
  return (
    <div className="np-block">
      <div className="np-block-head">
        <span className="np-kicker">Text</span>
        <button type="button" className="np-remove" aria-label="Remove text" title="Remove text" onClick={onRemove}>✕</button>
      </div>
      <textarea
        className="np-textarea" aria-label="Text" placeholder="Write anything…" rows={3} value={block.text}
        onChange={(e) => onChange({ ...block, text: rules.clipped(e.target.value, rules.maxTextLength) })}
      />
    </div>
  );
}

export function TableBlock({ block, onChange, onRemove }: { block: NotepadBlock; onChange: (b: NotepadBlock) => void; onRemove: () => void }) {
  const headings = block.cells[0] ?? [];
  const setCell = (row: number, column: number, value: string) =>
    onChange({ ...block, cells: block.cells.map((r, i) => (i === row ? r.map((c, j) => (j === column ? rules.clipped(value, rules.maxTableCellLength) : c)) : r)) });
  const label = (row: number, column: number) => {
    if (row === 0) return `Heading ${column + 1}`;
    const heading = headings[column] ?? "";
    return `Row ${row}, ${heading === "" ? `column ${column + 1}` : heading}`;
  };
  return (
    <div className="np-block np-block-table">
      <div className="np-block-head">
        <input
          className="grouped-field np-table-title" aria-label="Table name" placeholder="Table name" value={block.title}
          onChange={(e) => onChange({ ...block, title: rules.clipped(e.target.value, rules.maxTitleLength) })}
        />
        <button type="button" className="np-remove" aria-label="Remove table" title="Remove table" onClick={onRemove}>✕</button>
      </div>
      <div className="np-grid" role="group" aria-label={block.title || "Table"}>
        {block.cells.map((row, r) => (
          <div key={r} className={`np-grid-row${r === 0 ? " np-grid-head" : ""}`}>
            {row.map((value, c) => (
              <input
                key={c} className="grouped-field np-grid-cell num" aria-label={label(r, c)} placeholder={r === 0 ? "Heading" : ""}
                value={value} onChange={(e) => setCell(r, c, e.target.value)}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="np-block-foot">
        <button type="button" className="cal-text-button" disabled={block.cells.length - 1 >= rules.maxTableRows} onClick={() => onChange(rules.addingRow(block))}>+ Row</button>
        <button type="button" className="cal-text-button" disabled={headings.length >= rules.maxTableColumns} onClick={() => onChange(rules.addingColumn(block))}>+ Column</button>
      </div>
    </div>
  );
}

export function NotesSection({ notes, onChange }: { notes: string; onChange: (text: string) => void }) {
  return (
    <section className="np-notes" aria-labelledby="np-notes-heading">
      <h2 id="np-notes-heading" className="pe-heading">Notes</h2>
      <textarea
        className="np-textarea np-block" aria-labelledby="np-notes-heading" placeholder="Anything else from today…" rows={5}
        value={notes} onChange={(e) => onChange(rules.clipped(e.target.value, rules.maxNotesLength))}
      />
      <p className="np-meta">Only your club’s coaches see this page. None of it counts towards anyone’s volume, pieces or PBs.</p>
    </section>
  );
}
