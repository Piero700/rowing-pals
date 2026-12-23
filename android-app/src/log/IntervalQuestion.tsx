import { View } from "react-native";
import { GroupToggle } from "@/design/Grouped";
import { space } from "@/design/tokens";
import { answerInterval, expectedReps, type Piece } from "./draft";
import { AskCard } from "./AskCard";

/** Intervals, or one piece? Asked on every photographed piece; once answered it is a switch. */
export function IntervalQuestion({ piece, onChange }: { piece: Piece; onChange: (change: (piece: Piece) => Piece) => void }) {
  const answer = (interval: boolean) => onChange((p) => answerInterval(p, interval));
  if (piece.intervalAnswered) return <View style={{ marginHorizontal: -space.card }}><GroupToggle label="Intervals" value={piece.isInterval} onChange={answer} /></View>;
  const count = expectedReps(piece);
  const only = "Only the reps go on the leaderboards, not the total.";
  return piece.isInterval
    ? <AskCard title="This looks like intervals." detail={count ? `${count} × ${piece.repDistanceM}m with rests between. ${only}` : `Reps with rests between. ${only}`} yes="Yes" no="No, one piece" onYes={() => answer(true)} onNo={() => answer(false)} />
    : <AskCard title="This looks like one continuous piece." detail="No rests between. Had rests? Say it was intervals." yes="Yes" no="No, intervals" onYes={() => answer(false)} onNo={() => answer(true)} />;
}
