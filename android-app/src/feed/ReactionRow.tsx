import { useState } from "react";
import { ScrollView } from "react-native";
import { Pill } from "@/design/Buttons";
import { space } from "@/design/tokens";
import { ReactionPicker } from "./ReactionPicker";
import { reactionFor, type ReactionCount } from "./reactions";

/** The reactions on a post, and a button for another. */
export function ReactionRow({ counts, canReact, onToggle }: { counts: readonly ReactionCount[]; canReact: boolean; onToggle: (kind: string) => void }) {
  const [picking, setPicking] = useState(false);
  return (
    <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ gap: space.tight, alignItems: "center" }}>
        {counts.map(({ kind, count, mine }) => {
          const { emoji, name } = reactionFor(kind);
          return <Pill key={kind} title={`${emoji} ${count}`} label={`${name}, ${count}`} on={mine} disabled={!canReact} onPress={() => onToggle(kind)} />;
        })}
        {canReact ? <Pill title="＋☺︎" label="Choose a reaction" onPress={() => setPicking(true)} /> : null}
      </ScrollView>
      {picking ? <ReactionPicker counts={counts} onPick={onToggle} onClose={() => setPicking(false)} /> : null}
    </>
  );
}
