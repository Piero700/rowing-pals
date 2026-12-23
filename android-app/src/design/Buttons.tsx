import type { ReactNode } from "react";
import { ActivityIndicator, View } from "react-native";
import { Glass } from "./Glass";
import { Icon, type IconName } from "./Icon";
import { Press } from "./Press";
import { useColours } from "./theme";
import { icon as iconSize, radius, size, space, type Colours } from "./tokens";
import { Txt } from "./Txt";

type ButtonProps = { title: string; onPress: () => void; disabled?: boolean; busy?: boolean; label?: string };
const centred = { alignItems: "center", justifyContent: "center", flexDirection: "row", gap: space.tight } as const;

export function PrimaryButton({ title, onPress, disabled, busy, label }: ButtonProps) {
  const colours = useColours();
  const off = disabled === true && !busy;
  return (
    <Press onPress={onPress} disabled={disabled || busy} accessibilityLabel={label ?? title} accessibilityState={{ busy }}
      style={[centred, { minHeight: size.primaryButton, borderRadius: radius.button, paddingHorizontal: space.card, backgroundColor: off ? colours.raised : colours.brand }]}>
      {busy ? <ActivityIndicator color={colours.onBrand} /> : <Txt kind="row" colour={off ? "inkFaint" : "onBrand"}>{title}</Txt>}
    </Press>
  );
}

export function GlassButton({ title, onPress, disabled, busy, label, leading }: ButtonProps & { leading?: ReactNode }) {
  const colours = useColours();
  return (
    <Press onPress={onPress} disabled={disabled || busy} accessibilityLabel={label ?? title} style={{ opacity: disabled ? 0.45 : 1 }}>
      <Glass radius={radius.button} style={[centred, { minHeight: size.primaryButton, paddingHorizontal: space.card }]}>
        {busy ? <ActivityIndicator color={colours.ink} /> : <>{leading}<Txt kind="row">{title}</Txt></>}
      </Glass>
    </Press>
  );
}

export function TextButton({ title, onPress, disabled, busy, label, colour = "brand", align = "center" }: ButtonProps & { colour?: keyof Colours; align?: "center" | "flex-start" }) {
  const colours = useColours();
  return (
    <Press onPress={onPress} disabled={disabled || busy} accessibilityLabel={label ?? title} outer={{ alignSelf: align }}
      style={[centred, { minWidth: size.tap, minHeight: size.tap, opacity: disabled ? 0.45 : 1 }]}>
      {busy ? <ActivityIndicator color={colours.brand} /> : <Txt kind="row" colour={colour}>{title}</Txt>}
    </Press>
  );
}

export function DestructiveButton({ title, onPress, disabled, busy, label }: ButtonProps) {
  const colours = useColours();
  return (
    <Press onPress={onPress} disabled={disabled || busy} accessibilityLabel={label ?? title}
      style={[centred, { minHeight: size.primaryButton, borderRadius: radius.button, backgroundColor: colours.errorSoft }]}>
      {busy ? <ActivityIndicator color={colours.error} /> : <Txt kind="row" colour="error">{title}</Txt>}
    </Press>
  );
}

/** A small solid capsule at the end of a row: Follow, Accept, Join. */
export function RowButton({ title, onPress, prominent = true, busy, disabled, label }: ButtonProps & { prominent?: boolean }) {
  const colours = useColours();
  return (
    <Press disabled={busy || disabled} onPress={onPress} hitSlop={space.chip} accessibilityLabel={label ?? title}
      style={{ minHeight: size.segment, paddingHorizontal: space.screen, justifyContent: "center", borderRadius: radius.full, opacity: busy || disabled ? 0.6 : 1, backgroundColor: prominent ? colours.brand : colours.raised }}>
      <Txt kind="metaStrong" colour={prominent ? "onBrand" : "ink"}>{title}</Txt>
    </Press>
  );
}

/** A small capsule: reactions, filters, comment counts. */
export function Pill({ title, icon, on = false, onPress, label, disabled }: { title?: string; icon?: IconName; on?: boolean; onPress: () => void; label?: string; disabled?: boolean }) {
  const colours = useColours();
  return (
    <Press onPress={onPress} disabled={disabled} accessibilityLabel={label ?? title} accessibilityState={{ selected: on }} hitSlop={(size.tap - size.control) / 2}>
      <Glass radius={radius.full} style={[centred, { minWidth: size.tap, minHeight: size.control, paddingHorizontal: space.loose, backgroundColor: on ? colours.brandSoft : undefined }]}>
        {icon ? <Icon name={icon} size={iconSize.small} colour={on ? "brand" : "ink"} /> : null}
        {title ? <Txt kind="metaStrong" colour={on ? "brand" : "ink"}>{title}</Txt> : null}
      </Glass>
    </Press>
  );
}

export function IconButton({ name, label, onPress, colour = "ink", disabled }: { name: IconName; label: string; onPress: () => void; colour?: keyof Colours; disabled?: boolean }) {
  return (
    <Press onPress={onPress} disabled={disabled} accessibilityLabel={label} hitSlop={space.hair} style={{ opacity: disabled ? 0.45 : 1 }}>
      <Glass radius={radius.full} style={[centred, { width: size.iconButton, height: size.iconButton }]}>
        <Icon name={name} colour={colour} />
      </Glass>
    </Press>
  );
}

export function Row({ children, gap = space.tight }: { children: ReactNode; gap?: number }) {
  return <View style={{ flexDirection: "row", alignItems: "center", gap }}>{children}</View>;
}
