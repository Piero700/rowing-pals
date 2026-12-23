import { View } from "react-native";
import type { SessionBoat } from "@web/coach/boats/boatService";
import { boatTitle, firstName, riggingLine } from "@web/coach/rules/boatRules";
import { boatSetup, label } from "@web/coach/rules/boatType";
import { Kind } from "@/challenges/ChallengeBits";
import { useColours } from "@/design/theme";
import { radius, size, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { BoatStrip } from "./BoatStrip";

/** A boat with its name, its type and rigging, and its crew in it. */
export function BoatTile({ boat, names, mySeat = null }: { boat: SessionBoat; names: ReadonlyMap<string, string>; mySeat?: number | null }) {
  const colours = useColours();
  const setup = boatSetup(boat.boatType, boat.rigging, boat.sides);
  const crew = new Map(boat.seats.map((seat) => [seat.seat, firstName(names.get(seat.userId))]));
  return (
    <View style={{ gap: space.tight, paddingHorizontal: space.loose, paddingTop: space.loose, paddingBottom: space.tight, borderRadius: radius.card, borderWidth: size.hairline, borderColor: colours.cardEdge, backgroundColor: colours.card }}>
      <View style={{ gap: space.hair }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.chip }}>
          <Txt kind="name" numberOfLines={1} style={{ flexShrink: 1 }}>{boatTitle(boat.name, boat.boatType)}</Txt>
          <Kind text={label(boat.boatType)} />
        </View>
        <Txt kind="label" colour="inkSecondary">{riggingLine(setup)}</Txt>
      </View>
      <BoatStrip setup={setup} names={crew} colour={boat.colour} mySeat={mySeat} />
    </View>
  );
}
