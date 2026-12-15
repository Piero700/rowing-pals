import type { SupabaseClient } from "@supabase/supabase-js";
import { useId, useRef, useState } from "react";
import { getSupabase } from "../../lib/supabase";
import { boatPhrase, crewQuestion } from "../../rules/crewAsk";
import { RowerAvatar } from "../rowers/RowerAvatar";
import { BOAT_TYPES, label, type BoatType } from "../rules/boatType";
import type { ClubMember, Practice, PracticeResponse } from "../rules/calendarTypes";
import { GROUP_NAMES, ROWER_GROUPS, rowerGroupOf } from "../rules/rowerGroup";
import { announce } from "../shared/announce";
import { countText } from "../shared/display";
import { useDialog } from "../shared/useDialog";
import { answerOf, askForCrew } from "./crewRequests";

const ANSWER_WORDS = { going: "Available", cant: "Can’t" } as const;

/** Ask for a crew (decision 131): the boat, who to ask (everyone who hasn't answered is ticked to start with) and the
 * words they get. Only those rowers are alerted; their answer is the session's own Available or Can't. */
export function AskCrewDialog({ practice, members, responses, client, now, onSent, onClose }: {
  practice: Practice;
  /** Everyone the session is for. */
  members: readonly ClubMember[];
  responses: readonly PracticeResponse[];
  client?: SupabaseClient;
  now: Date;
  onSent: () => void;
  onClose: () => void;
}) {
  const heading = useId();
  const root = useRef<HTMLDivElement>(null);
  const [boat, setBoat] = useState<BoatType>("8+");
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set(members.filter((m) => answerOf(m.id, responses) === null).map((m) => m.id)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useDialog(root, onClose, { busy });

  const set = (ids: string[], on: boolean) =>
    setPicked((current) => {
      const next = new Set(current);
      for (const id of ids) if (on) next.add(id); else next.delete(id);
      return next;
    });

  async function send() {
    setBusy(true);
    setError(null);
    try {
      await askForCrew(client ?? getSupabase(), practice.id, boat, [...picked]);
    } catch (e) {
      setError(`Couldn’t ask them. ${e instanceof Error ? e.message : ""}`.trim());
      setBusy(false);
      return;
    }
    announce(`Asked ${countText(picked.size, "rower")}.`);
    onSent();
    onClose();
  }

  return (
    <div className="pe-scrim">
      <div ref={root} className="pe-dialog cm-dialog" role="dialog" aria-modal="true" aria-labelledby={heading}>
        <div className="bt-add-head">
          <button type="button" className="pe-text-button" disabled={busy} onClick={onClose}>Cancel</button>
          <h2 id={heading}>Ask for a crew</h2>
          <button type="button" className="pe-text-button pe-text-button-bold num" disabled={busy || picked.size === 0} onClick={() => void send()}>
            {busy ? "Asking…" : picked.size === 0 ? "Ask" : `Ask ${picked.size}`}
          </button>
        </div>
        <fieldset className="pe-fieldset" disabled={busy}>
          <h3 className="pe-heading">Boat</h3>
          <div className="pe-chips" role="group" aria-label="Boat">
            {[...BOAT_TYPES].reverse().map((t) => (
              <button key={t} type="button" className="pe-chip num" aria-label={boatPhrase(t)} aria-pressed={t === boat} onClick={() => setBoat(t)}>{label(t)}</button>
            ))}
          </div>
          <h3 className="pe-heading">They get</h3>
          <p className="cal-note num">“{crewQuestion(boat, practice.startsAt, now)}”</p>
          {members.length === 0 && <p className="cm-empty">Nobody is in the squads this session is for.</p>}
          {ROWER_GROUPS.map((group) => {
            const people = members.filter((m) => rowerGroupOf(m) === group);
            if (people.length === 0) return null;
            const all = people.every((m) => picked.has(m.id));
            return (
              <div key={group}>
                <div className="pe-item-head cm-members-head">
                  <h3 className="pe-heading">{GROUP_NAMES[group]}</h3>
                  <button type="button" className="cal-text-button" aria-label={`${all ? "Clear" : "Tick all"}, ${GROUP_NAMES[group]}`}
                    onClick={() => set(people.map((m) => m.id), !all)}>{all ? "Clear" : "Tick all"}</button>
                </div>
                <ul className="cm-list">
                  {people.map((m) => {
                    const answer = answerOf(m.id, responses);
                    return (
                      <li key={m.id}>
                        <label className="cm-row cm-pick">
                          <RowerAvatar name={m.displayName} />
                          <span className="cm-who">
                            <span className="cm-name">{m.displayName}{m.side === "cox" && <> <span className="av-cox">COX</span></>}</span>
                            <span className="cm-detail">{answer ? ANSWER_WORDS[answer] : "No answer"}</span>
                          </span>
                          <input type="checkbox" aria-label={m.displayName} checked={picked.has(m.id)} onChange={(e) => set([m.id], e.target.checked)} />
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
          {error && <p className="cal-error" role="alert">{error}</p>}
        </fieldset>
      </div>
    </div>
  );
}
