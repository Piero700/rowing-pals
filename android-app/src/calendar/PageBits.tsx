import { View } from "react-native";
import { weekdayShort } from "@web/coach/rules/calendarRules";
import type { PracticeAnswer } from "@web/coach/rules/calendarTypes";
import { useEffect, useState, type ReactNode } from "react";
import { TextButton } from "@/design/Buttons";
import { Group, GroupField, GroupNote } from "@/design/Grouped";
import { Hint } from "@/design/Hint";
import { Icon, type IconName } from "@/design/Icon";
import { useColours } from "@/design/theme";
import { icon as iconSize, radius, size, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { AnswerControl } from "./AnswerControl";
import type { Answered } from "./calendarService";

/** The weekday over the day's number. */
export function DateBlock({ date }: { date: Date }) {
  const colours = useColours();
  return (
    <View importantForAccessibility="no-hide-descendants" style={{ width: size.dateBlockWidth, minHeight: size.dateBlockHeight, borderRadius: radius.panel, alignItems: "center", justifyContent: "center", backgroundColor: colours.raised }}>
      <Txt kind="tag" maxFontSizeMultiplier={1.1}>{weekdayShort(date)}</Txt>
      <Txt kind="name" maxFontSizeMultiplier={1.1}>{date.getDate()}</Txt>
    </View>
  );
}

export function Fact({ icon, children }: { icon: IconName; children: string }) {
  return (
    <View style={{ flexDirection: "row", gap: space.gap }}>
      <View style={{ paddingTop: space.hair / 2 }}><Icon name={icon} size={iconSize.detail} colour="inkSecondary" /></View>
      <Txt style={{ flex: 1 }}>{children}</Txt>
    </View>
  );
}

export function PageSection({ title, children }: { title: string; children: ReactNode }) {
  return <View style={{ gap: space.tight }}><Txt kind="heading" accessibilityRole="header">{title}</Txt>{children}</View>;
}

type Props = { label: string; held: Answered | null; canAnswer: boolean; busy: boolean; error: string | null; closed: string; onSave: (answer: PracticeAnswer, reason: string) => void };

/** Available · Can’t, then a reason or a note that only coaches see, with Save once it's changed. */
export function AnswerSection({ label, held, canAnswer, busy, error, closed, onSave }: Props) {
  const saved = held?.reason ?? "";
  const [reason, setReason] = useState(saved);
  useEffect(() => setReason(saved), [held?.answer, saved]);
  const changed = reason.trim() !== saved.trim();
  const word = held?.answer === "cant" ? "reason" : "note";
  return (
    <>
      <AnswerControl wide label={label} answer={held?.answer ?? null} disabled={!canAnswer || busy} onChange={(answer) => onSave(answer, "")} />
      {error ? <GroupNote error>{error}</GroupNote> : null}
      {held && (canAnswer || saved) ? (
        <View style={{ gap: space.chip }}>
          <Group>
            <View style={{ flexDirection: "row", alignItems: "center", paddingRight: changed && canAnswer ? space.card : 0 }}>
              <View style={{ flex: 1 }}>
                <GroupField placeholder={held.answer === "cant" ? "Reason (optional)" : "Note (optional)"} value={reason} onChangeText={setReason} editable={canAnswer} maxLength={300} returnKeyType="done" onSubmitEditing={() => changed && onSave(held.answer, reason)} />
              </View>
              {changed && canAnswer ? <TextButton title="Save" label={`Save ${word}`} busy={busy} onPress={() => onSave(held.answer, reason)} /> : null}
            </View>
          </Group>
          <View style={{ paddingHorizontal: space.caption }}><Hint>{`Only your club’s coaches see your ${word}.`}</Hint></View>
        </View>
      ) : null}
      {canAnswer ? null : <Txt kind="meta" colour="inkSecondary">{closed}</Txt>}
    </>
  );
}
