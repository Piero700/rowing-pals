import { router } from "expo-router";
import { useCallback, useEffect, useRef, useState, type ComponentRef } from "react";
import { BackHandler, StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { PrimaryButton, TextButton } from "@/design/Buttons";
import { useHints } from "@/design/Hint";
import { useColours } from "@/design/theme";
import { radius, size, space, tour } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { tourSeen } from "@/lib/prefs";
import { barVisibility } from "@/shell/barVisibility";
import { onReplay, stepsFor, tourTarget } from "./tourState";

type Box = { x: number; y: number; width: number; height: number };
const pathTo = (key: string) => (key === "index" ? "/" : `/${key}`);

/** Five cards over the tab bar, once on each phone while helper text is on, and again from Settings. */
export function FirstRunTour({ isRower }: { isRower: boolean }) {
  const colours = useColours();
  const hints = useHints();
  const steps = stepsFor(isRower);
  const [index, setIndex] = useState<number | null>(null);
  const [screen, setScreen] = useState<Box | null>(null);
  const [hole, setHole] = useState<Box | null>(null);
  const cover = useRef<ComponentRef<typeof View>>(null);
  const step = index === null ? null : steps[index];
  const begin = useCallback(() => {
    barVisibility.show();
    setIndex(0);
  }, []);
  useEffect(() => onReplay(begin), [begin]);
  useEffect(() => {
    if (!hints) return;
    // Once the first screen has settled.
    const timer = setTimeout(() => void tourSeen.ready.then(() => tourSeen.get() === "no" && begin()), tour.waitMs);
    return () => clearTimeout(timer);
  }, [begin, hints]);
  const target = step?.target;
  useEffect(() => {
    if (!target) return;
    if (target !== "log") router.navigate(pathTo(target));
    tourTarget(target).current?.measureInWindow((x, y, width, height) => setHole({ x, y, width, height }));
  }, [target, screen]);
  const finish = useCallback(() => {
    setIndex(null);
    setHole(null);
    tourSeen.set("yes");
    router.navigate("/");
  }, []);
  useEffect(() => {
    if (index === null) return;
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      finish();
      return true;
    });
    return () => back.remove();
  }, [finish, index]);
  if (!step || index === null) return null;
  const isLast = index === steps.length - 1;
  const at = hole && screen ? { x: hole.x - screen.x - tour.inset, y: hole.y - screen.y - tour.inset, width: hole.width + tour.inset * 2, height: hole.height + tour.inset * 2 } : null;
  return (
    <View ref={cover} accessibilityViewIsModal style={StyleSheet.absoluteFill} onLayout={() => cover.current?.measureInWindow((x, y, width, height) => setScreen({ x, y, width, height }))}>
      {screen ? (
        <Svg width={screen.width} height={screen.height} style={StyleSheet.absoluteFill}>
          <Path fillRule="evenodd" fill={colours.scrim} d={`M0 0H${screen.width}V${screen.height}H0Z${at ? pill(at) : ""}`} />
        </Svg>
      ) : null}
      {screen && at ? (
        <View style={{ position: "absolute", left: space.screen, right: space.screen, bottom: screen.height - at.y + tour.gap, alignItems: "center" }}>
          <View style={{ width: "100%", maxWidth: size.formMax, gap: space.tight, padding: space.card, borderRadius: radius.card, borderWidth: 1, borderColor: colours.glassEdge, borderTopColor: colours.glassHighlight, backgroundColor: colours.card }}>
            <Txt kind="section" colour="inkSecondary">{`${index + 1} of ${steps.length}`}</Txt>
            <Txt kind="heading" accessibilityRole="header">{step.title}</Txt>
            <Txt colour="inkSecondary">{step.body}</Txt>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: space.tight }}>
              {isLast ? <View /> : <TextButton title="Skip" onPress={finish} />}
              <PrimaryButton title={isLast ? "Done" : "Next"} onPress={() => (isLast ? finish() : setIndex(index + 1))} />
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
}

/** A rectangle with fully round ends, as a path. */
function pill({ x, y, width, height }: Box): string {
  const r = Math.min(width, height) / 2;
  return `M${x + r} ${y}H${x + width - r}A${r} ${r} 0 0 1 ${x + width} ${y + r}V${y + height - r}A${r} ${r} 0 0 1 ${x + width - r} ${y + height}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + height - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;
}
