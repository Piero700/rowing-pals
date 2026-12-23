import { Children, Fragment, isValidElement, type ReactNode } from "react";
import { Switch, TextInput, View, type TextInputProps } from "react-native";
import { Icon, type IconName } from "./Icon";
import { Press } from "./Press";
import { useColours } from "./theme";
import { icon as iconSize, radius, size, space, type } from "./tokens";
import { Txt } from "./Txt";

/** One card for a group of rows, with a hairline between them. */
export function Group({ header, footer, children }: { header?: string; footer?: string | null; children: ReactNode }) {
  const colours = useColours();
  const rows = Children.toArray(children).filter(isValidElement);
  return (
    <View style={{ gap: space.chip }}>
      {header ? <Txt kind="section" colour="inkSecondary" accessibilityRole="header" style={{ paddingHorizontal: space.card }}>{header}</Txt> : null}
      <View style={{ borderRadius: radius.card, borderWidth: size.hairline, borderColor: colours.cardEdge, backgroundColor: colours.card, overflow: "hidden" }}>
        {rows.map((row, index) => (
          <Fragment key={row.key ?? index}>
            {index > 0 ? <View style={{ height: size.hairline, marginLeft: space.card, backgroundColor: colours.line }} /> : null}
            {row}
          </Fragment>
        ))}
      </View>
      {footer ? <Txt kind="label" colour="inkSecondary" style={{ paddingHorizontal: space.card }}>{footer}</Txt> : null}
    </View>
  );
}

const line = { flexDirection: "row", alignItems: "center", gap: space.tight, paddingHorizontal: space.card, minHeight: size.row } as const;

export function GroupRow({ label, children }: { label: string; children?: ReactNode }) {
  return (
    <View style={line}>
      <Txt numberOfLines={1} style={{ flexShrink: 0 }}>{label}</Txt>
      <View style={{ flex: 1, alignItems: "flex-end" }}>{children}</View>
    </View>
  );
}

/** A row that opens something: label left, value right, chevron. */
export function GroupLink({ label, detail, value, placeholder, onPress, leading }: { label: string; detail?: string; value?: string | null; placeholder?: string; onPress: () => void; leading?: IconName }) {
  return (
    <Press onPress={onPress} accessibilityLabel={[label, value, detail].filter(Boolean).join(", ")} style={[line, { paddingVertical: detail ? space.tight : 0 }]}>
      {leading ? <Icon name={leading} size={iconSize.detail} colour="inkSecondary" /> : null}
      {detail ? <View style={{ flex: 1 }}><Txt>{label}</Txt><Txt kind="label" colour="inkSecondary">{detail}</Txt></View> : <Txt numberOfLines={1}>{label}</Txt>}
      <Txt colour={value ? "inkSecondary" : "brand"} numberOfLines={1} style={{ flex: detail ? undefined : 1, textAlign: "right" }}>{value ?? placeholder ?? ""}</Txt>
      <Icon name="chevronRight" size={iconSize.small} colour="inkFaint" />
    </Press>
  );
}

export function GroupButton({ title, onPress, destructive = false, disabled }: { title: string; onPress: () => void; destructive?: boolean; disabled?: boolean }) {
  return (
    <Press onPress={onPress} disabled={disabled} accessibilityLabel={title} style={[line, { opacity: disabled ? 0.45 : 1 }]}>
      <Txt colour={destructive ? "error" : "brand"}>{title}</Txt>
    </Press>
  );
}

export function GroupToggle({ label, detail, value, onChange, disabled }: { label: string; detail?: string | null; value: boolean; onChange: (on: boolean) => void; disabled?: boolean }) {
  const colours = useColours();
  return (
    <View style={[line, { paddingVertical: detail ? space.tight : 0 }]}>
      <View style={{ flex: 1 }}>
        <Txt>{label}</Txt>
        {detail ? <Txt kind="label" colour="inkSecondary">{detail}</Txt> : null}
      </View>
      <Switch accessibilityLabel={label} value={value} onValueChange={onChange} disabled={disabled}
        trackColor={{ true: colours.brand, false: colours.raised }} thumbColor={value ? colours.onBrand : colours.ink} />
    </View>
  );
}

/** A row whose control needs the whole width: its name and what it does, then the control under them. */
export function GroupStack({ label, detail, children }: { label: string; detail?: string | null; children: ReactNode }) {
  return (
    <View style={{ gap: space.tight, paddingHorizontal: space.card, paddingVertical: space.loose }}>
      <View>
        <Txt>{label}</Txt>
        {detail ? <Txt kind="label" colour="inkSecondary">{detail}</Txt> : null}
      </View>
      {children}
    </View>
  );
}

/** One of a few choices listed in full, with a tick beside the one that's on. */
export function GroupChoice({ label, detail, selected, onPress, disabled }: { label: string; detail?: string; selected: boolean; onPress: () => void; disabled?: boolean }) {
  return (
    <Press accessibilityRole="radio" accessibilityState={{ checked: selected }} accessibilityLabel={detail ? `${label}, ${detail}` : label} disabled={disabled} onPress={onPress} style={[line, { paddingVertical: space.tight }]}>
      <View style={{ flex: 1 }}>
        <Txt>{label}</Txt>
        {detail ? <Txt kind="label" colour="inkSecondary">{detail}</Txt> : null}
      </View>
      {selected ? <Icon name="check" size={iconSize.detail} colour="brand" /> : null}
    </Press>
  );
}

/** A box to type in. With a `label` the value sits on the right; without one the placeholder names it. */
export function GroupField({ label, style, ...input }: TextInputProps & { label?: string }) {
  const colours = useColours();
  const field = (
    <TextInput placeholderTextColor={colours.inkFaint} selectionColor={colours.brand} maxFontSizeMultiplier={1.4} accessibilityLabel={label ?? input.placeholder} {...input}
      style={[label ? type.detail : type.body, { flex: 1, minWidth: 0, minHeight: size.row, paddingVertical: space.tight, color: colours.ink, fontVariant: ["tabular-nums"], textAlign: label ? "right" : "left", lineHeight: undefined }, style]} />
  );
  return <View style={line}>{label ? <Txt style={{ flexShrink: 0 }}>{label}</Txt> : null}{field}</View>;
}

export function GroupNote({ children, error = false }: { children: string; error?: boolean }) {
  return <Txt kind="meta" colour={error ? "error" : "inkSecondary"} accessibilityLiveRegion={error ? "polite" : "none"} style={{ paddingHorizontal: space.card }}>{children}</Txt>;
}
