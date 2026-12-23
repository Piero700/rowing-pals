import { Icon, type IconName } from "./Icon";
import { Press } from "./Press";
import { useColours } from "./theme";
import { icon, size, space } from "./tokens";
import { Txt } from "./Txt";

/** An action along the bottom of a card, under a line. */
export function PanelLink({ title, icon: name, onPress }: { title: string; icon: IconName; onPress: () => void }) {
  const colours = useColours();
  return (
    <Press onPress={onPress} accessibilityLabel={title} outer={{ marginHorizontal: -space.card, marginBottom: -space.card, marginTop: space.caption }}
      style={{ flexDirection: "row", alignItems: "center", gap: space.tight, minHeight: size.row, paddingHorizontal: space.card, borderTopWidth: size.hairline, borderTopColor: colours.line }}>
      <Icon name={name} size={icon.small} colour="brand" />
      <Txt kind="row" colour="brand">{title}</Txt>
    </Press>
  );
}
