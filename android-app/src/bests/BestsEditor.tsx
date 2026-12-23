import { useState } from "react";
import { TextInput, View } from "react-native";
import { entryFrom, textFromEntry } from "@web/rules/durationEntry";
import { GlassButton, IconButton } from "@/design/Buttons";
import { Group, GroupButton } from "@/design/Grouped";
import { Sheet } from "@/design/Sheet";
import { useColours } from "@/design/theme";
import { radius, size, space, type } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { duration, splitOf } from "@/lib/format";
import { isInvalid, isStillCoachs, missingHint, newRow, parsed, titleOf, type BestRow } from "./bestRow";

export function BestsEditor({ rows, onChange }: { rows: BestRow[]; onChange: (rows: BestRow[]) => void }) {
  const [choosing, setChoosing] = useState(false);
  const change = (key: string, values: Partial<BestRow>) => onChange(rows.map((row) => (row.key === key ? { ...row, ...values } : row)));
  const add = (kind: BestRow["kind"]) => {
    setChoosing(false);
    onChange([...rows, newRow(kind)]);
  };
  return (
    <View style={{ gap: space.tight }}>
      {rows.map((row) => <BestCard key={row.key} row={row} onChange={(values) => change(row.key, values)} onRemove={() => onChange(rows.filter((r) => r.key !== row.key))} />)}
      <GlassButton title="Add another best" onPress={() => setChoosing(true)} />
      {choosing ? (
        <Sheet title="Add a best" onClose={() => setChoosing(false)}>
          <Group>
            <GroupButton title="A distance, e.g. 1k in 3:15" onPress={() => add("distance")} />
            <GroupButton title="A time, e.g. 20 minutes, 5,400m" onPress={() => add("time")} />
          </Group>
        </Sheet>
      ) : null}
    </View>
  );
}

function BestCard({ row, onChange, onRemove }: { row: BestRow; onChange: (values: Partial<BestRow>) => void; onRemove: () => void }) {
  const colours = useColours();
  const title = titleOf(row);
  const value = parsed(row);
  const wrong = isInvalid(row);
  const hint = missingHint(row);
  const time = (
    <Box key="time" label={row.kind === "distance" ? "Your time" : "How long"} name={`${title}, time`} placeholder={row.kind === "distance" ? "0:00.0" : "20:00"} wrong={wrong} value={row.timeText}
      onChange={(text) => onChange({ timeText: typedTime(text, row.kind === "distance") })} decimal={row.kind === "distance"} />
  );
  const metres = row.fixedM === null
    ? <Box key="metres" label={row.kind === "distance" ? "Distance" : "Metres covered"} name={`${title}, metres`} placeholder="metres" unit="m" wrong={wrong} value={row.metresText} onChange={(text) => onChange({ metresText: text.replace(/\D/g, "").slice(0, 6) })} />
    : null;
  return (
    <View style={{ gap: space.tight, padding: space.card, borderRadius: radius.card, borderWidth: size.hairline, borderColor: colours.cardEdge, backgroundColor: colours.card }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Txt kind="row">{title}</Txt>
        {row.fixedM === null ? <IconButton name="close" label={`Remove ${title}`} onPress={onRemove} colour="inkSecondary" /> : null}
      </View>
      <View style={{ flexDirection: "row", gap: space.tight }}>{row.kind === "distance" ? [metres, time] : [time, metres]}</View>
      {isStillCoachs(row) ? <Txt kind="label" colour="inkSecondary">Entered by your coach</Txt> : null}
      {hint ? <Txt kind="label" colour="inkSecondary">{hint}</Txt> : null}
      {wrong ? <Txt kind="label" colour="error">Check this one: it should be 100m or more, with a split between 1:00 and 5:00 /500m.</Txt> : null}
      {value ? <Txt kind="label" colour="inkSecondary">{`${duration(splitOf(value.timeMs, value.distanceM))} /500m`}</Txt> : null}
    </View>
  );
}

/** Digits fill from the right and the colon goes in by itself ("7024" is 70:24, "702.4" is 7:02.4). */
export function typedTime(text: string, allowsTenths: boolean): string {
  return textFromEntry(entryFrom(text, allowsTenths));
}

type BoxProps = { label: string; name: string; placeholder: string; unit?: string; wrong: boolean; value: string; onChange: (text: string) => void; decimal?: boolean };
function Box({ label, name, placeholder, unit, wrong, value, onChange, decimal = false }: BoxProps) {
  const colours = useColours();
  return (
    <View style={{ flex: 1, gap: space.chip }}>
      <Txt kind="label" colour="inkSecondary">{label}</Txt>
      <View style={{ flexDirection: "row", alignItems: "center", minHeight: size.input, paddingHorizontal: space.card, borderRadius: radius.input, borderWidth: size.hairline, borderColor: wrong ? colours.error : colours.line, backgroundColor: colours.ground }}>
        <TextInput accessibilityLabel={name} placeholder={placeholder} placeholderTextColor={colours.inkFaint} value={value} onChangeText={onChange} keyboardType={decimal ? "decimal-pad" : "number-pad"}
          style={[type.body, { lineHeight: undefined, flex: 1, minWidth: 0, color: colours.ink, fontVariant: ["tabular-nums"] }]} />
        {unit ? <Txt kind="body" colour="inkSecondary">{unit}</Txt> : null}
      </View>
    </View>
  );
}
