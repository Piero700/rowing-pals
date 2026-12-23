import { View } from "react-native";
import type { PracticeAnswer } from "@web/coach/rules/calendarTypes";
import { Segmented } from "@/design/Segmented";
import { month } from "@/design/tokens";

const ANSWERS: readonly PracticeAnswer[] = ["going", "cant"];

/** Available · Can’t. Nothing is chosen until they answer; once it has started, it shows the answer but can't change. */
export function AnswerControl({ answer, disabled = false, wide = false, label, onChange }: { answer: PracticeAnswer | null; disabled?: boolean; wide?: boolean; label: string; onChange: (answer: PracticeAnswer) => void }) {
  return (
    <View style={wide ? undefined : { width: month.answer }}>
      <Segmented label={label} options={["Available", "Can’t"]} selected={answer ? ANSWERS.indexOf(answer) : -1} disabled={disabled} onSelect={(index) => onChange(ANSWERS[index])} />
    </View>
  );
}
