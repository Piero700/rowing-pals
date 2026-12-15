// Notes (decision 130): one shared note for the session, kept for coaches. Typing @ and choosing a rower copies that
// paragraph to the rower's own notes when it is saved. If another coach saved first nothing is written over: both texts show.
import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Link } from "react-router-dom";
import { getSupabase } from "../../lib/supabase";
import { links } from "../calendar/calendarLinks";
import { SeriesChoice } from "../calendar/SeriesChoice";
import { dayLabel, time } from "../rules/calendarRules";
import { announce } from "../shared/announce";
import { LoadError } from "../shared/LoadError";
import { useUnsavedGuard } from "../shared/useUnsavedGuard";
import { copiesFor, matching, mentionAt, withMention, type MentionCopy, type Person } from "./mentions";
import {
  addRowerNote, deleteRowerNote, loadRowerNotes, notepadNote, practiceNote, updateRowerNote, type NoteSource, type NoteVersion, type RowerNote,
} from "./sessionService";

const MAX_NOTE = 10_000;
const MAX_ROWER_NOTE = 2_000;

const message = (e: unknown) => (e instanceof Error ? e.message : "");

export interface NotesTabProps {
  /** The session, and the erg session whose notepad keeps its note. */
  source: NoteSource;
  /** The club's rowers, without the coach themself. */
  rowers: readonly Person[];
  myId: string;
  /** Owners and co-owners change any coach's note. */
  canManage: boolean;
  people: ReadonlyMap<string, string>;
  client?: SupabaseClient;
}

export function NotesTab({ source, rowers, myId, canManage, people, client }: NotesTabProps) {
  const { practiceId, workoutId } = source;
  const db = useCallback(() => client ?? getSupabase(), [client]);
  // An erg session's note is its notepad's, where the iPhone reads it.
  const store = useMemo(() => (workoutId ? notepadNote(db(), workoutId) : practiceNote(db(), practiceId ?? "")), [db, practiceId, workoutId]);

  const [base, setBase] = useState<NoteVersion | null>(null);
  const [text, setText] = useState("");
  const [theirs, setTheirs] = useState<NoteVersion | null>(null);
  const [chosen, setChosen] = useState<Person[]>([]);
  const [failed, setFailed] = useState<{ copies: MentionCopy[]; reason: string } | null>(null);
  const [notes, setNotes] = useState<RowerNote[] | null>(null);
  const [notesError, setNotesError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copying, setCopying] = useState(false);
  /** What is being typed into the notes about rowers, by note. */
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [tries, setTries] = useState(0);

  useEffect(() => {
    let current = true;
    setLoadError(null);
    store.load().then(
      (v) => {
        if (!current) return;
        setBase(v);
        setText(v.text);
      },
      (e) => current && setLoadError(message(e)),
    );
    return () => {
      current = false;
    };
  }, [store, tries]);

  const readNotes = useCallback(async () => {
    try {
      setNotes(await loadRowerNotes(db(), { practiceId, workoutId }));
      setNotesError(null);
    } catch (e) {
      setNotesError(message(e));
    }
  }, [db, practiceId, workoutId]);
  useEffect(() => {
    void readNotes();
  }, [readNotes]);

  const dirty = base !== null && text !== base.text;
  // One guard for the whole tab: the router asks only the last one on a page.
  useUnsavedGuard(dirty || copying || failed !== null || (notes ?? []).some((n) => drafts[n.id] !== undefined && drafts[n.id] !== n.text));

  const copies = base ? copiesFor(base.text, text, chosen, rowers) : [];
  const tooLong = copies.find((c) => c.text.length > MAX_ROWER_NOTE);

  async function copy(all: MentionCopy[]) {
    setCopying(true);
    const left: MentionCopy[] = [];
    let reason = "";
    for (const c of all) {
      try {
        await addRowerNote(db(), c.rowerId, c.text, { practiceId, workoutId });
      } catch (e) {
        left.push(c);
        reason = message(e);
      }
    }
    setFailed(left.length > 0 ? { copies: left, reason } : null);
    setCopying(false);
    await readNotes();
  }

  async function save() {
    if (!base) return;
    const sent = text;
    const toCopy = copies;
    setBusy(true);
    setError(null);
    try {
      const result = await store.save(sent, base);
      // The same text came back: an earlier try was saved and only its answer was lost.
      if (!result.saved && result.version.text !== sent) {
        setTheirs(result.version);
        setBase(result.version);
        return;
      }
      setBase({ ...result.version, text: sent });
      setTheirs(null);
      setChosen([]);
      announce("Note saved.");
      if (toCopy.length > 0) await copy([...(failed?.copies ?? []), ...toCopy]);
    } catch (e) {
      setError(`Couldn’t save the note. ${message(e)}`.trim());
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ss-notes">
      <section className="ss-note" aria-labelledby="ss-note-heading">
        <h2 id="ss-note-heading" className="pe-heading">Session note</h2>
        <p className="cal-note">Only coaches can read this.</p>
        {loadError !== null && <LoadError what="the note" detail={loadError} onRetry={() => setTries(tries + 1)} />}
        {!base && loadError === null && <p className="cal-note" aria-busy="true">Loading…</p>}
        {theirs && (
          <div className="ss-theirs" role="alert">
            <p>{theirs.by ? people.get(theirs.by) ?? "Another coach" : "Another coach"} saved this note while you were writing, so yours isn’t saved yet. Theirs says:</p>
            <p className="ss-theirs-text">{theirs.text === "" ? "(nothing: they cleared it)" : theirs.text}</p>
            {theirs.text !== "" && (
              <button type="button" className="cal-text-button" onClick={() => {
                setText((mine) => `${theirs.text}\n\n${mine}`);
                setTheirs(null);
              }}>Put theirs above mine</button>
            )}
          </div>
        )}
        {base && (
          <>
            <NoteBox text={text} onChange={setText} rowers={rowers} disabled={busy} onChoose={(p) => setChosen((all) => [...all, p])} />
            <p className="cal-note">Type @ and choose a rower to copy that paragraph to their notes. The copy is its own note: changing this one later doesn’t change it.</p>
            {copies.length > 0 && <p className="ss-copies">Saving copies a paragraph to {[...new Set(copies.map((c) => c.name))].join(", ")}.</p>}
            {tooLong && <p className="form-error" role="alert">{`The paragraph for ${tooLong.name} is too long to copy. A rower’s note holds 2,000 characters.`}</p>}
            {error && <p className="form-error" role="alert">{error}</p>}
            <div className="ss-save">
              <button type="button" className="cal-head-button d-primary" disabled={busy || !dirty || tooLong !== undefined} onClick={() => void save()}>
                {busy ? "Saving…" : theirs ? "Save mine instead" : dirty || base.text === "" ? "Save note" : "Saved ✓"}
              </button>
            </div>
          </>
        )}
        {failed && (
          <div className="cal-error-row">
            <p className="cal-error" role="alert">{`The note is saved, but it couldn’t be copied to ${[...new Set(failed.copies.map((c) => c.name))].join(", ")}. ${failed.reason}`.trim()}</p>
            <button type="button" className="cal-text-button" disabled={copying} onClick={() => void copy(failed.copies)}>Try again</button>
            <button type="button" className="cal-text-button" disabled={copying} onClick={() => setFailed(null)}>Don’t copy</button>
          </div>
        )}
      </section>

      <section className="ss-rower-notes" aria-labelledby="ss-rowers-heading">
        <h2 id="ss-rowers-heading" className="pe-heading">Notes about rowers</h2>
        <p className="cal-note">Rowers never see these.</p>
        {notesError !== null && <LoadError what="the notes about rowers" detail={notesError} onRetry={() => void readNotes()} />}
        {notes?.length === 0 && <p className="sp-none">None from this session yet.</p>}
        {notes && notes.length > 0 && (
          <ul className="ss-note-list">
            {notes.map((n) => (
              <RowerNoteItem key={n.id} note={n} draft={drafts[n.id] ?? null}
                setDraft={(t) => setDrafts(({ [n.id]: _, ...rest }) => (t === null ? rest : { ...rest, [n.id]: t }))}
                rower={people.get(n.rowerId) ?? rowers.find((r) => r.id === n.rowerId)?.name ?? "A rower"}
                author={n.authorId === myId ? "You" : (n.authorId && people.get(n.authorId)) || "A coach"} mayChange={canManage || n.authorId === myId}
                onSave={async (t) => {
                  await updateRowerNote(db(), n.id, t);
                  await readNotes();
                }}
                onDelete={async () => {
                  await deleteRowerNote(db(), n.id);
                  await readNotes();
                }} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/** The note's text, with the list of rowers that opens on @: arrows and Enter, or a click; Escape closes it. */
function NoteBox({ text, onChange, rowers, disabled, onChoose }: {
  text: string; onChange: (text: string) => void; rowers: readonly Person[]; disabled: boolean; onChoose: (p: Person) => void;
}) {
  const list = useId();
  const box = useRef<HTMLTextAreaElement>(null);
  const [caret, setCaret] = useState<number | null>(null);
  const [closedAt, setClosedAt] = useState<number | null>(null);
  const [active, setActive] = useState(0);
  const putCaret = useRef<number | null>(null);

  const at = caret === null ? null : mentionAt(text, caret);
  const found = at && at.start !== closedAt ? matching(at.query, rowers) : [];
  const shown = Math.min(active, Math.max(found.length - 1, 0));

  useEffect(() => {
    if (putCaret.current === null || !box.current) return;
    box.current.focus();
    box.current.setSelectionRange(putCaret.current, putCaret.current);
    putCaret.current = null;
  }, [text]);

  const choose = (p: Person) => {
    if (!at || caret === null) return;
    const next = withMention(text, at.start, caret, p.name);
    putCaret.current = next.caret;
    setCaret(next.caret);
    // Chosen: the list stays shut for this @, so Enter starts a new line.
    setClosedAt(at.start);
    setActive(0);
    onChange(next.text);
    onChoose(p);
  };
  const onKey = (e: KeyboardEvent) => {
    if (found.length === 0 || e.nativeEvent.isComposing) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setActive((shown + (e.key === "ArrowDown" ? 1 : found.length - 1)) % found.length);
    } else if (e.key === "Enter" || e.key === "Tab") {
      e.preventDefault();
      choose(found[shown]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      setClosedAt(at!.start);
    }
  };

  return (
    <div className="ss-box">
      <textarea ref={box} className="np-textarea" aria-labelledby="ss-note-heading" placeholder="How it went, what to change next time…" rows={8} maxLength={MAX_NOTE}
        readOnly={disabled} value={text} aria-autocomplete="list" aria-controls={found.length > 0 ? list : undefined}
        aria-activedescendant={found.length > 0 ? `${list}-${shown}` : undefined}
        onChange={(e) => {
          setCaret(e.target.selectionStart);
          setActive(0);
          if (closedAt !== null && e.target.value[closedAt] !== "@") setClosedAt(null);
          onChange(e.target.value);
        }}
        onSelect={(e) => setCaret(e.currentTarget.selectionStart)} onBlur={() => setCaret(null)} onKeyDown={onKey} />
      {found.length > 0 && (
        <ul id={list} className="ss-people" role="listbox" aria-label="Rowers">
          {found.map((p, i) => (
            <li key={p.id} id={`${list}-${i}`} role="option" aria-selected={i === shown} className="ss-person"
              // Before the box loses its place.
              onMouseDown={(e) => {
                e.preventDefault();
                choose(p);
              }}>{p.name}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function RowerNoteItem({ note, rower, author, mayChange, draft, setDraft, onSave, onDelete }: {
  note: RowerNote; draft: string | null; setDraft: (text: string | null) => void; rower: string; author: string; mayChange: boolean; onSave: (text: string) => Promise<void>; onDelete: () => Promise<void>;
}) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (work: () => Promise<void>, what: string) => {
    setBusy(true);
    setError(null);
    try {
      await work();
      setDraft(null);
    } catch (e) {
      setError(`Couldn’t ${what} the note. ${message(e)}`.trim());
    } finally {
      setBusy(false);
    }
  };
  return (
    <li className="ss-note-item">
      <div className="ss-note-head">
        <Link className="ss-link ss-note-rower" to={links.rower(note.rowerId)}>{rower}</Link>
        <span className="ss-quiet num">{author} · {dayLabel(note.createdAt)} {time(note.createdAt)}</span>
      </div>
      {draft === null ? <p className="ss-note-text">{note.text}</p> : (
        <textarea className="np-textarea" aria-label={`Note about ${rower}`} rows={3} maxLength={MAX_ROWER_NOTE} value={draft} onChange={(e) => setDraft(e.target.value)} />
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
      {mayChange && (
        <div className="ss-note-actions">
          {draft === null ? (
            <>
              <button type="button" className="cal-text-button" aria-label={`Edit the note about ${rower}`} onClick={() => setDraft(note.text)}>Edit</button>
              <button type="button" className="cal-text-button ss-danger" aria-label={`Delete the note about ${rower}`} disabled={busy} onClick={() => setAsking(true)}>Delete</button>
            </>
          ) : (
            <>
              <button type="button" className="cal-text-button" disabled={busy || draft.trim() === ""} onClick={() => void run(() => onSave(draft), "save")}>Save</button>
              <button type="button" className="cal-text-button" disabled={busy} onClick={() => setDraft(null)}>Cancel</button>
            </>
          )}
        </div>
      )}
      {asking && (
        <SeriesChoice title={`Delete this note about ${rower}?`} message="It can’t be brought back. The session note stays as it is."
          choices={[{ label: "Delete", destructive: true, onChoose: () => {
            setAsking(false);
            void run(onDelete, "delete");
          } }]}
          dismissLabel="Cancel" onDismiss={() => setAsking(false)} />
      )}
    </li>
  );
}
