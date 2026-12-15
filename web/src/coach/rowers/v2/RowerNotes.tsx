// A rower's Notes tab (decision 130): what coaches wrote about them and their results on each erg session, together, newest
// first, with a box to add a note. Rowers never see the notes, and a coach never sees the ones about themself.
import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { getSupabase } from "../../../lib/supabase";
import { links } from "../../calendar/calendarLinks";
import { dayLabel, dayText, time } from "../../rules/calendarRules";
import * as nb from "../../rules/notebookRules";
import { splitTenthsText, whenText } from "../../rules/workoutRules";
import { MAX_ROWER_NOTE, RowerNoteItem } from "../../session/RowerNoteItem";
import { addRowerNote, deleteRowerNote, loadNotesAbout, updateRowerNote, type NoteAbout, type NoteSource } from "../../session/sessionService";
import { announce } from "../../shared/announce";
import { missingText } from "../../shared/display";
import { LoadError } from "../../shared/LoadError";
import type { CoachingTeam } from "../../shared/useCoachingTeam";
import { useUnsavedGuard } from "../../shared/useUnsavedGuard";
import { rowerLines } from "../../workouts/sessionList";
import { useSessionList } from "../../workouts/useSessionList";
import { Section } from "../RowerSections";

const message = (e: unknown) => (e instanceof Error ? e.message : "");

export type NotesTeam = Pick<CoachingTeam, "ready" | "myId" | "canManage" | "people">;

type Entry = { key: string; day: string; at: number } & ({ note: NoteAbout } | { line: nb.NotebookLine });

/** Notes and results in one list, newest first; on one day the notes come first, the latest at the top. */
export function timeline(notes: readonly NoteAbout[], lines: readonly nb.NotebookLine[]): Entry[] {
  const all: Entry[] = [
    ...notes.map((note) => ({ key: note.id, day: dayText(note.createdAt), at: note.createdAt.getTime(), note })),
    ...lines.map((line) => ({ key: line.page.workout.id, day: line.page.workout.workoutDate, at: 0, line })),
  ];
  return all.sort((a, b) => (a.day === b.day ? b.at - a.at : a.day < b.day ? 1 : -1));
}

const sourceLink = ({ practiceId, workoutId }: NoteSource): string | null =>
  practiceId ? links.session(practiceId, "notes") : workoutId ? `${links.ergSession(workoutId)}?tab=notes` : null;

export function RowerNotes({ rowerId, rowerName, clubId, team, client, now }: {
  rowerId: string; rowerName: string; clubId: string; team: NotesTeam; client?: SupabaseClient; now: Date;
}) {
  const box = useId();
  const db = useCallback(() => client ?? getSupabase(), [client]);
  const isMe = team.myId !== "" && team.myId === rowerId;
  const [notes, setNotes] = useState<NoteAbout[] | null>(null);
  const [notesError, setNotesError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** What is being typed into the notes already there, by note. */
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const list = useSessionList(clubId, { client, now });
  const lines = useMemo(() => rowerLines(list.data, rowerId), [list.data, rowerId]);

  const read = useCallback(async () => {
    try {
      setNotes(await loadNotesAbout(db(), rowerId));
      setNotesError(null);
    } catch (e) {
      setNotesError(message(e));
    }
  }, [db, rowerId]);
  useEffect(() => {
    void read();
  }, [read]);

  useUnsavedGuard(text.trim() !== "" || (notes ?? []).some((n) => drafts[n.id] !== undefined && drafts[n.id] !== n.text), true);

  async function add() {
    setBusy(true);
    setError(null);
    try {
      await addRowerNote(db(), rowerId, text, { practiceId: null, workoutId: null });
      setText("");
      announce("Note saved.");
      await read();
    } catch (e) {
      setError(`Couldn’t save the note. ${message(e)}`.trim());
    } finally {
      setBusy(false);
    }
  }

  const entries = timeline(isMe ? [] : notes ?? [], lines);
  const loading = !team.ready || (!isMe && notes === null && notesError === null) || (!list.data && list.error === null);
  return (
    <div className="rp-column">
      {isMe ? <p className="cal-note">Only other coaches can read notes about you.</p> : team.ready && (
        <div className="rn-add">
          <label className="pe-heading" htmlFor={box}>Add a note</label>
          <textarea id={box} className="np-textarea" rows={3} maxLength={MAX_ROWER_NOTE} placeholder={`What to remember about ${rowerName}…`}
            readOnly={busy} value={text} onChange={(e) => setText(e.target.value)} />
          <div className="rn-foot">
            <p className="cal-note">Every coach in your club can read it. Rowers never see these.</p>
            <button type="button" className="cal-head-button d-primary" disabled={busy || text.trim() === ""} onClick={() => void add()}>{busy ? "Saving…" : "Save note"}</button>
          </div>
          {error && <p className="form-error" role="alert">{error}</p>}
        </div>
      )}
      <Section title="Notes and scores">
        {!isMe && notesError !== null && <LoadError what="the notes" detail={notesError} onRetry={() => void read()} />}
        {list.error !== null && <LoadError what="their sessions" detail={list.error} onRetry={list.retry} />}
        {loading && <p className="cal-note" aria-busy="true">Loading…</p>}
        {!loading && entries.length === 0 && notesError === null && list.error === null && <p className="rp-card rc-empty">{isMe ? "No scores yet." : "No notes or scores yet."}</p>}
        {!loading && entries.length > 0 && (
          <ul className="rp-card rp-notes">
            {entries.map((e) => {
              if ("line" in e) return <ScoreLine key={e.key} line={e.line} />;
              const n = e.note;
              const from = sourceLink(n.source);
              return (
                <RowerNoteItem key={e.key} note={n} rower={rowerName} draft={drafts[n.id] ?? null}
                  setDraft={(t) => setDrafts(({ [n.id]: _, ...rest }) => (t === null ? rest : { ...rest, [n.id]: t }))}
                  head={(
                    <>
                      <span className="ss-quiet num">{n.authorId === team.myId ? "You" : (n.authorId && team.people.get(n.authorId)) || "A coach"} · {dayLabel(n.createdAt)} {time(n.createdAt)}</span>
                      {from && <Link className="ss-link" to={from}>From a session</Link>}
                    </>
                  )}
                  mayChange={team.canManage || n.authorId === team.myId}
                  onSave={async (t) => {
                    await updateRowerNote(db(), n.id, t);
                    await read();
                  }}
                  onDelete={async () => {
                    await deleteRowerNote(db(), n.id);
                    await read();
                  }} />
              );
            })}
          </ul>
        )}
        <Link className="rp-add-score" to={links.rowerResults(rowerId)}>Open in Sessions &amp; results</Link>
      </Section>
    </div>
  );
}

/** Their average on an erg session, posted or typed in by a coach, opening the session's results. */
function ScoreLine({ line }: { line: nb.NotebookLine }) {
  const average = nb.rowAverage(line.row);
  return (
    <li className="rn-score">
      <Link className="rp-note" to={links.workout(line.page.workout.id)}>
        <span>{line.page.workout.title}</span>
        <span className="rc-meta num">{whenText(line.page.workout)}</span>
        <span className="num">{average === null ? missingText("na") : splitTenthsText(average)}</span>
      </Link>
    </li>
  );
}
