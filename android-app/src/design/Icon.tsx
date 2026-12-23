import { RP_ICONS, type RPIconName } from "@web/icons/rpIcons";
import { Children, isValidElement, type ReactNode } from "react";
import Svg, { Circle, Ellipse, G, Line, Path, Polyline, Rect } from "react-native-svg";
import { useColours } from "./theme";
import { icon, iconStroke, type Colours } from "./tokens";

const shapes = { path: Path, circle: Circle, rect: Rect, line: Line, polyline: Polyline, ellipse: Ellipse, g: G } as const;

/** The web apps' icon drawings are DOM elements; the same drawing in the phone's shapes. */
function drawn(node: ReactNode): ReactNode {
  return Children.map(node, (child) => {
    if (!isValidElement<{ children?: ReactNode }>(child)) return null;
    const { children, ...props } = child.props;
    if (typeof child.type !== "string") return drawn(children);
    const Shape = shapes[child.type as keyof typeof shapes] as typeof G | undefined;
    return Shape ? <Shape {...props}>{children ? drawn(children) : null}</Shape> : null;
  });
}

export type IconName = RPIconName;
type Props = { name: IconName; size?: number; colour?: keyof Colours };

export function Icon({ name, size = icon.regular, colour = "ink" }: Props) {
  const colours = useColours();
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={colours[colour]} color={colours[colour]}
      strokeWidth={iconStroke(size)} strokeLinecap="round" strokeLinejoin="round">
      {drawn(RP_ICONS[name])}
    </Svg>
  );
}
