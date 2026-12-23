import { useState } from "react";
import { messageFor } from "@web/auth/authService";
import { label as labelOf, problem as problemOf } from "@web/coach/rules/clubTestRules";
import { entryFrom, millisecondsFromEntry } from "@web/rules/durationEntry";
import { typedTime } from "@/bests/BestsEditor";
import { PrimaryButton } from "@/design/Buttons";
import { Group, GroupField } from "@/design/Grouped";
import { Hint } from "@/design/Hint";
import { Segmented } from "@/design/Segmented";
import { Sheet } from "@/design/Sheet";
import { Txt } from "@/design/Txt";
import { addClubTest } from "./testBoards";

export function AddClubTest({ existing, onClose, onAdded }: { existing: readonly { label: string }[]; onClose: () => void; onAdded: () => Promise<void> }) {
  const [isDistance, setIsDistance] = useState(true);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ms = isDistance ? null : millisecondsFromEntry(entryFrom(text, false));
  const distanceM = isDistance && text ? Number(text) : null;
  const seconds = ms === null ? null : ms / 1000;
  const problem = !isDistance && text && ms === null ? "That isn’t a time: minutes and seconds go up to 59." : problemOf(distanceM, seconds, existing);
  const name = labelOf(distanceM, seconds);
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await addClubTest(distanceM, seconds);
      onClose();
      await onAdded();
    } catch (e) {
      setError(messageFor(e));
      setBusy(false);
    }
  };
  return (
    <Sheet title="Add a club test" onClose={onClose}>
      <Hint kind="meta">Every member of your club will see it under Test results and can post to it.</Hint>
      <Segmented label="Kind of test" options={["Distance", "Time"]} selected={isDistance ? 0 : 1} onSelect={(i) => { setIsDistance(i === 0); setText(""); }} />
      <Group>
        <GroupField label={isDistance ? "Distance (m)" : "Time"} placeholder={isDistance ? "3000" : "20:00"} keyboardType="number-pad" autoFocus value={text} onChangeText={(typed) => setText(isDistance ? typed.replace(/\D/g, "").slice(0, 6) : typedTime(typed, false))} />
      </Group>
      <Txt kind="meta" colour={text && problem ? "error" : "inkSecondary"}>
        {text && problem ? problem : name ? `Shown as ${name}. Results rank by ${isDistance ? "fastest time" : "furthest distance"}.` : isDistance ? "A whole number of metres, e.g. 750 or 3000." : "Minutes and seconds, e.g. 20:00 or 0:30."}
      </Txt>
      {error ? <Txt kind="meta" colour="error">{error}</Txt> : null}
      <PrimaryButton title={name ? `Add ${name} test` : "Add test"} disabled={problem !== null} busy={busy} onPress={() => void save()} />
    </Sheet>
  );
}
