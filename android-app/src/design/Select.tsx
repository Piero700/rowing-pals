import { useState } from "react";
import { View } from "react-native";
import { Group } from "./Grouped";
import { Icon } from "./Icon";
import { Press } from "./Press";
import { Sheet } from "./Sheet";
import { useColours } from "./theme";
import { icon, radius, size, space } from "./tokens";
import { Txt } from "./Txt";

export type Option<Value> = { value: Value; name: string };

/** A labelled box showing the choice made; tapping it lists the others. */
export function Select<Value>({ label, options, value, onChange }: { label: string; options: readonly Option<Value>[]; value: Value; onChange: (value: Value) => void }) {
  const colours = useColours();
  const [open, setOpen] = useState(false);
  const chosen = options.find((option) => option.value === value)?.name ?? "";
  return (
    <View style={{ gap: space.chip }}>
      <Txt kind="labelStrong" colour="inkSecondary">{label}</Txt>
      <Press accessibilityLabel={`${label}, ${chosen}. Change`} onPress={() => setOpen(true)}
        style={{ flexDirection: "row", alignItems: "center", gap: space.tight, minHeight: size.row, paddingHorizontal: space.card, borderRadius: radius.input, borderWidth: size.hairline, borderColor: colours.line, backgroundColor: colours.card }}>
        <Txt style={{ flex: 1 }}>{chosen}</Txt>
        <Icon name="chevronUpDown" size={icon.small} colour="inkFaint" />
      </Press>
      {open ? <OptionSheet title={label} options={options} value={value} onChange={onChange} onClose={() => setOpen(false)} /> : null}
    </View>
  );
}

export function OptionSheet<Value>({ title, options, value, onChange, onClose }: { title: string; options: readonly Option<Value>[]; value?: Value; onChange: (value: Value) => void; onClose: () => void }) {
  return (
    <Sheet title={title} onClose={onClose}>
      <Group>
        {options.map((option) => {
          const on = option.value === value;
          return (
            <Press key={option.name} accessibilityRole="radio" accessibilityLabel={option.name} accessibilityState={{ checked: on }}
              onPress={() => {
                onChange(option.value);
                onClose();
              }}
              style={{ flexDirection: "row", alignItems: "center", gap: space.tight, minHeight: size.row, paddingHorizontal: space.card }}>
              <Txt style={{ flex: 1 }}>{option.name}</Txt>
              {on ? <Icon name="check" size={icon.small} colour="brand" /> : null}
            </Press>
          );
        })}
      </Group>
    </Sheet>
  );
}
