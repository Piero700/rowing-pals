import { BlurView } from "expo-blur";
import { createContext, useContext, useEffect, useState, type ComponentRef, type ReactNode, type RefObject } from "react";
import { AccessibilityInfo, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { useTheme } from "./theme";

/** The content the floating bars blur. Glass that sits inside that content is a plain tint, as it has nothing behind it to blur. */
export const GlassBackdrop = createContext<RefObject<ComponentRef<typeof View> | null> | null>(null);

function useReduceTransparency(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isHighTextContrastEnabled?.().then(setReduced, () => undefined);
    const watching = AccessibilityInfo.addEventListener?.("highTextContrastChanged", setReduced);
    return () => watching?.remove();
  }, []);
  return reduced;
}

type Props = { radius: number; selected?: boolean; style?: StyleProp<ViewStyle>; children?: ReactNode };

/** Glass: a tint, a darker outer edge and a light top rim. Solid when the phone asks for high contrast. */
export function Glass({ radius, selected = false, style, children }: Props) {
  const { colours, isDark } = useTheme();
  const backdrop = useContext(GlassBackdrop);
  const solid = useReduceTransparency();
  const tint = solid ? (selected ? colours.card : colours.raised) : selected ? colours.glassFillStrong : colours.glassFill;
  return (
    <View style={[{ borderRadius: radius }, style]}>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: "hidden", backgroundColor: backdrop && !solid ? undefined : tint }]}>
        {backdrop && !solid ? (
          <BlurView blurTarget={backdrop} blurMethod="dimezisBlurView" intensity={40} tint={isDark ? "dark" : "light"} style={StyleSheet.absoluteFill}>
            <View style={[StyleSheet.absoluteFill, { backgroundColor: tint }]} />
          </BlurView>
        ) : null}
        <View style={[StyleSheet.absoluteFill, { borderRadius: radius, borderWidth: 1, borderColor: colours.glassEdge }]} />
        <View style={[StyleSheet.absoluteFill, { margin: 1, borderRadius: radius - 1, borderTopWidth: 1, borderBottomWidth: 1, borderTopColor: colours.glassHighlight, borderBottomColor: colours.glassLowlight }]} />
      </View>
      {children}
    </View>
  );
}
