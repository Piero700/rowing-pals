import { Fragment, type ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { Icon } from "@/design/Icon";
import { Press } from "@/design/Press";
import { useColours } from "@/design/theme";
import { icon, profile, radius, size, space, type Colours } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { longTitle, shortTitle, type BestTile } from "./profileRules";

export function Panel({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const colours = useColours();
  return <View style={[{ gap: space.loose, padding: space.card, borderRadius: radius.card, borderWidth: size.hairline, borderColor: colours.cardEdge, backgroundColor: colours.card }, style]}>{children}</View>;
}

export function SectionTitle({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: size.tap, marginTop: space.tight }}>
      <Txt kind="section" colour="inkSecondary" accessibilityRole="header">{title}</Txt>
      {children}
    </View>
  );
}

export function Chip({ text }: { text: string }) {
  const colours = useColours();
  return <View style={{ paddingHorizontal: space.tight, paddingVertical: space.chip, borderRadius: radius.full, backgroundColor: colours.raised }}><Txt kind="label" colour="inkSecondary">{text}</Txt></View>;
}

/** A few figures side by side, with a line between them. */
export function StatRow({ stats }: { stats: readonly { value: string; label: string }[] }) {
  const colours = useColours();
  return (
    <Panel style={{ flexDirection: "row", alignItems: "center", gap: 0, paddingHorizontal: space.caption, paddingVertical: space.loose }}>
      {stats.map((stat, index) => (
        <Fragment key={stat.label}>
          {index > 0 ? <View style={{ width: size.hairline, height: profile.statRule, backgroundColor: colours.line }} /> : null}
          <View accessible accessibilityLabel={`${stat.value} ${stat.label}`} style={{ flex: 1, alignItems: "center", paddingHorizontal: space.hair }}>
            <Txt kind="figure" numberOfLines={1} adjustsFontSizeToFit>{stat.value}</Txt>
            <Txt kind="label" colour="inkSecondary" numberOfLines={1} adjustsFontSizeToFit>{stat.label}</Txt>
          </View>
        </Fragment>
      ))}
    </Panel>
  );
}

/** Two tiles across. Tapping one with a result opens how it got there. */
export function BestTiles({ tiles, onOpen, long = false }: { tiles: readonly BestTile[]; onOpen: (key: string) => void; long?: boolean }) {
  const rows = Array.from({ length: Math.ceil(tiles.length / 2) }, (_, row) => tiles.slice(row * 2, row * 2 + 2));
  return (
    <View style={{ gap: space.tight }}>
      {rows.map((row) => (
        <View key={row[0].test.key} style={{ flexDirection: "row", gap: space.tight }}>
          {row.map((tile) => <Tile key={tile.test.key} tile={tile} long={long} onOpen={onOpen} />)}
          {row.length === 1 ? <View style={{ flex: 1 }} /> : null}
        </View>
      ))}
    </View>
  );
}
function Tile({ tile: { test, value }, long, onOpen }: { tile: BestTile; long: boolean; onOpen: (key: string) => void }) {
  const colours = useColours();
  return (
    <Press outer={{ flex: 1 }} disabled={value === null} onPress={() => onOpen(test.key)} accessibilityLabel={`${test.label} personal best, ${value ?? "none"}`}
      style={{ minHeight: profile.tile, gap: space.hair, padding: space.loose, borderRadius: radius.input, borderWidth: size.hairline, borderColor: colours.line, backgroundColor: colours.card }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: space.tight }}>
        <Txt kind="labelStrong" colour="inkSecondary">{long ? longTitle(test) : shortTitle(test)}</Txt>
        {value ? <Icon name="chevronRight" size={icon.chip} colour="inkSecondary" /> : null}
      </View>
      <Txt kind="name" colour={value ? "records" : "inkSecondary"}>{value ?? "—"}</Txt>
      <Txt kind="label" colour="inkFaint">{value ? (long ? "Personal best" : "View PB history") : "No result yet"}</Txt>
    </Press>
  );
}

export function Line({ label, value, strong = false, colour }: { label: string; value: string; strong?: boolean; colour?: keyof Colours }) {
  return (
    <View accessible style={{ flexDirection: "row", alignItems: "baseline", gap: space.gap, paddingHorizontal: space.card, paddingVertical: space.gap, minHeight: size.row }}>
      <Txt kind={strong ? "row" : "detail"} colour={strong ? "ink" : "inkSecondary"} style={{ flex: 1 }}>{label}</Txt>
      <Txt kind={strong ? "row" : "detail"} colour={colour}>{value}</Txt>
    </View>
  );
}
