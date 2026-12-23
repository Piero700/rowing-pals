import { Children, isValidElement, type CSSProperties, type ReactNode } from "react";
import Svg, { Circle, Ellipse, G, Line, Path, Rect, Text } from "react-native-svg";
import { RaceBoat, type RaceBoatProps } from "@web/coach/boats/drawing/RaceBoat";
import { useTheme } from "@/design/theme";
import { boatPalettes, type BoatColours } from "@/design/tokens";

const shapes = { g: G, path: Path, circle: Circle, rect: Rect, line: Line, ellipse: Ellipse } as const;
/** The websites colour the drawing with these classes. */
const FILL: Record<string, keyof BoatColours | "mine"> = {
  "rb-water": "water", "rb-buoy": "buoy", "rb-buoy-mark": "buoyMark", "rb-puddle": "puddle", "rb-shell": "shell", "rb-sheen": "sheen", "rb-cockpit": "cockpit", "rb-rigger-fill": "rigger", "rb-blade": "blade",
  "rb-kit-fill": "kit", "rb-mine-fill": "mine", "rb-cap": "cap", "rb-tag": "tag", "rb-tag-mine": "mine", "rb-tag-block": "tagBlock", "rb-tag-mark": "tagBlockInk", "rb-tag-name": "tagInk", "rb-tag-name-mine": "inkOnMine",
};
const STROKE: Record<string, keyof BoatColours | "mine"> = {
  "rb-grid": "grid", "rb-wake": "wake", "rb-hull-edge": "hullEdge", "rb-rigger-line": "rigger", "rb-oar": "oar", "rb-blade-edge": "bladeEdge", "rb-kit-stroke": "kit", "rb-mine-stroke": "mine", "rb-cap": "hullEdge",
  "rb-figure-edge": "hullEdge", "rb-legs": "legs", "rb-ring-mine": "mine", "rb-leader": "leader",
};
/** From the middle of a line of capitals down to where they stand, as a share of their size. */
const CAPITALS_DROP = 0.36;

type Props = { className?: string; style?: CSSProperties; children?: ReactNode; y?: number; fontSize?: number };

function paint(names: string, table: Record<string, keyof BoatColours | "mine">, colours: BoatColours, mine: string): string | undefined {
  const found = names.split(" ").filter((name) => name in table).at(-1);
  if (!found) return undefined;
  const role = table[found];
  return role === "mine" ? mine : colours[role];
}

/** The websites' boat drawing, in the phone's shapes, so every boat looks the same everywhere. */
function drawn(node: ReactNode, colours: BoatColours, mine: string): ReactNode {
  return Children.map(node, (child) => {
    if (!isValidElement<Props>(child)) return null;
    if (typeof child.type === "function") return drawn((child.type as (props: Props) => ReactNode)(child.props), colours, mine);
    const { className = "", style, children, ...rest } = child.props;
    const place: Record<string, unknown> = Object.fromEntries(Object.entries(rest).filter(([name]) => name !== "dominantBaseline" && name !== "role" && !name.includes("-")));
    const own = {
      ...place,
      fill: (style?.fill as string | undefined) ?? paint(className, FILL, colours, mine) ?? (place.fill as string | undefined) ?? "none",
      stroke: (style?.stroke as string | undefined) ?? paint(className, STROKE, colours, mine),
    };
    if (child.type === "text") return <Text {...own} y={(rest.y ?? 0) + (rest.fontSize ?? 0) * CAPITALS_DROP} fontWeight="800" fontFamily="sans-serif">{Children.toArray(children).join("")}</Text>;
    const Shape = shapes[child.type as keyof typeof shapes] as typeof G | undefined;
    if (!Shape) return drawn(children, colours, mine);
    return child.type === "g" ? <G>{drawn(children, colours, mine)}</G> : <Shape {...own} />;
  });
}

type SvgProps = { width: number; height: number; "aria-label": string; children: ReactNode };

/** A boat to scale from above, on open water, with its crew's names. */
export function BoatDrawing(props: RaceBoatProps) {
  const { colours, isDark } = useTheme();
  const frame = RaceBoat(props).props as { children: ReactNode };
  const svg = Children.toArray(frame.children).find((child) => isValidElement(child) && child.type === "svg");
  if (!isValidElement<SvgProps>(svg)) return null;
  const { width, height, children } = svg.props;
  return (
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} accessible accessibilityRole="image" accessibilityLabel={svg.props["aria-label"]}>
      {drawn(children, isDark ? boatPalettes.dark : boatPalettes.light, colours.brand)}
    </Svg>
  );
}
