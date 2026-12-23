import { View } from "react-native";
import { Press } from "@/design/Press";
import { Sheet } from "@/design/Sheet";
import { useColours } from "@/design/theme";
import { radius, size, space, type } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { REACTIONS, type ReactionCount } from "./reactions";

export function ReactionPicker({ counts, onPick, onClose }: { counts: readonly ReactionCount[]; onPick: (kind: string) => void; onClose: () => void }) {
  const colours = useColours();
  return (
    <Sheet title="Choose a reaction" onClose={onClose}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: space.tight }}>
        {REACTIONS.map((reaction) => {
          const mine = counts.some((count) => count.kind === reaction.key && count.mine);
          return (
            <Press key={reaction.key} accessibilityLabel={reaction.name} accessibilityState={{ selected: mine }} outer={{ width: `${100 / 6}%`, paddingHorizontal: space.caption }}
              onPress={() => {
                if (!mine) onPick(reaction.key);
                onClose();
              }}
              style={{ minHeight: size.reaction, alignItems: "center", justifyContent: "center", borderRadius: radius.feedInner, backgroundColor: mine ? colours.brandSoft : colours.raised }}>
              <Txt style={type.groupBest} allowFontScaling={false}>{reaction.emoji}</Txt>
            </Press>
          );
        })}
      </View>
    </Sheet>
  );
}
