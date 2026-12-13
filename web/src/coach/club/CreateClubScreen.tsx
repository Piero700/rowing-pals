import { useEffect, useState, type FormEvent } from "react";
import { FormError, FormNotice, InputRow } from "../../auth/FormBits";
import { messageFor } from "../../auth/authService";
import { GroupedCard } from "../../components/GroupedCard";
import { GroupedRow } from "../../components/GroupedRow";
import { getSupabase } from "../../lib/supabase";
import { makeMeCoach } from "../gate/gateService";
import { maxLength, problem, takenMessage, tidied } from "../rules/clubNameRules";
import { clubFocusChoices, clubNameIsFree, createClub, joinPolicyChoices, policyNote, type JoinPolicy } from "./clubService";

/** Create a club (the fields and words of the iPhone's ClubFormView): you become its owner, and may also coach it. */
export function CreateClubScreen({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [policy, setPolicy] = useState<JoinPolicy>("approval");
  const [focus, setFocus] = useState<string>(clubFocusChoices[0]);
  const [description, setDescription] = useState("");
  const [coach, setCoach] = useState(true);
  const [taken, setTaken] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Asks the database whether the name is free once typing pauses; a failed check says nothing and Create still answers.
  useEffect(() => {
    setTaken(false);
    if (problem(name) !== null) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const free = await clubNameIsFree(getSupabase(), tidied(name));
        if (!cancelled) setTaken(!free);
      } catch {
        /* the check is a courtesy */
      }
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [name]);

  const canCreate = problem(name) === null && !taken && !busy;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!canCreate) return;
    setError(null);
    setBusy(true);
    try {
      const client = getSupabase();
      await createClub(client, { name: tidied(name), description, location, policy, focus });
    } catch (e) {
      setError(messageFor(e));
      setBusy(false);
      return;
    }
    // The club exists now. If making the creator a coach fails, move on anyway: the gate then offers "Make me a coach".
    if (coach) {
      try {
        await makeMeCoach(getSupabase());
      } catch {
        /* the gate offers Make me a coach */
      }
    }
    onDone();
  }

  return (
    <main className="form-page">
      <h1>Create a club</h1>
      <p className="form-notice">Start your crew. You’ll become the club owner.</p>
      <div className="form-gap" />
      <form onSubmit={submit}>
        <GroupedCard>
          <InputRow label="Club name" value={name} maxLength={maxLength} placeholder="Your club name" onChange={(e) => setName(e.target.value)} />
          <InputRow label="Location" value={location} maxLength={80} placeholder="City or online" onChange={(e) => setLocation(e.target.value)} />
          <GroupedRow label="Who can join">
            <select className="grouped-input" aria-label="Who can join" value={policy} onChange={(e) => setPolicy(e.target.value as JoinPolicy)}>
              {joinPolicyChoices.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
          </GroupedRow>
          <GroupedRow label="Club focus">
            <select className="grouped-input" aria-label="Club focus" value={focus} onChange={(e) => setFocus(e.target.value)}>
              {clubFocusChoices.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </GroupedRow>
          <div className="grouped-row">
            <textarea
              className="grouped-field"
              aria-label="Description"
              rows={3}
              maxLength={400}
              placeholder="Description: what brings your crew together?"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <GroupedRow label="I coach this club">
            <input type="checkbox" aria-label="I coach this club" checked={coach} onChange={(e) => setCoach(e.target.checked)} />
          </GroupedRow>
        </GroupedCard>
        <FormNotice message={policyNote(policy)} />
        {taken && <p className="form-error" role="alert">{takenMessage(name)}</p>}
        <FormError message={error} />
        <div className="form-gap" />
        <button className="form-button" type="submit" disabled={!canCreate}>Create</button>
      </form>
      <button className="form-link" type="button" onClick={onCancel}>Back</button>
    </main>
  );
}
