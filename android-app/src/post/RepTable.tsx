import { View } from "react-native";
import { useColours } from "@/design/theme";
import { size, space, type Colours } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { fastestOf, type Rep } from "@/feed/reps";
import { duration, metres } from "@/lib/format";

/** Every rep of an interval piece, with the fastest split in the records colour. */
export function RepTable({ reps }: { reps: readonly Rep[] }) {
  const colours = useColours();
  const fastest = fastestOf(reps)?.number;
  const cell = (text: string, colour: keyof Colours = "ink") => <Txt kind="row" colour={colour} numberOfLines={1} adjustsFontSizeToFit style={{ flex: 1, textAlign: "center" }}>{text}</Txt>;
  return (
    <View>
      <View importantForAccessibility="no-hide-descendants" style={{ flexDirection: "row", paddingVertical: space.caption }}>
        <Txt kind="label" colour="inkSecondary" style={{ width: size.repNumber }}>#</Txt>
        {["Time", "Metres", "/500m", "Rate"].map((name) => <Txt key={name} kind="label" colour="inkSecondary" style={{ flex: 1, textAlign: "center" }}>{name}</Txt>)}
      </View>
      {reps.map((rep) => (
        <View key={rep.number} accessible accessibilityLabel={[`Rep ${rep.number}`, duration(rep.timeMs), metres(rep.distanceM), `split ${duration(rep.splitMs)}`, rep.rate && `rate ${rep.rate}`, rep.number === fastest && "fastest"].filter(Boolean).join(", ")}
          style={{ flexDirection: "row", alignItems: "center", minHeight: size.segment, borderTopWidth: size.hairline, borderTopColor: colours.cardEdge }}>
          <Txt kind="label" colour="inkFaint" style={{ width: size.repNumber }}>{rep.number}</Txt>
          {cell(duration(rep.timeMs))}
          {cell(metres(rep.distanceM))}
          {cell(duration(rep.splitMs), rep.number === fastest ? "records" : "ink")}
          {cell(rep.rate ? String(rep.rate) : "–", rep.rate ? "ink" : "inkFaint")}
        </View>
      ))}
    </View>
  );
}
