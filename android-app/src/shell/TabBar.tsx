import { useEffect, useRef, useState } from "react";
import { Animated, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Glass } from "@/design/Glass";
import { Icon, type IconName } from "@/design/Icon";
import { Press } from "@/design/Press";
import { useColours } from "@/design/theme";
import { icon, motion, radius, size, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { useReduceMotion } from "@/design/useReduceMotion";
import { tourTarget } from "@/tour/tourState";
import { useBarExpanded } from "./barVisibility";

export type TabItem = { key: string; label: string; icon: IconName };
type Props = { items: readonly TabItem[]; selected: number; onSelect: (index: number) => void; onLog: (() => void) | null };

/** The floating glass bar, and the round Log button beside it for people who row. */
export function TabBar({ items, selected, onSelect, onLog }: Props) {
  const colours = useColours();
  const insets = useSafeAreaInsets();
  const expanded = useBarExpanded();
  const still = useReduceMotion();
  const shown = useRef(new Animated.Value(1)).current;
  const x = useRef(new Animated.Value(0)).current;
  const [width, setWidth] = useState(0);
  const each = width / items.length;
  useEffect(() => {
    Animated.timing(shown, { toValue: expanded ? 1 : 0, duration: still ? 0 : motion.bar, useNativeDriver: true }).start();
  }, [expanded, shown, still]);
  useEffect(() => {
    if (still) x.setValue(each * selected);
    else Animated.spring(x, { toValue: each * selected, useNativeDriver: true, ...motion.thumb }).start();
  }, [each, selected, still, x]);
  const side = onLog ? size.tabSide : size.tabSideNoLog;
  return (
    <View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, bottom: Math.max(size.tabBottom, insets.bottom + space.tight), flexDirection: "row", gap: size.tabGap, paddingHorizontal: side, width: "100%", maxWidth: size.formMax, marginHorizontal: "auto" }}>
      <Animated.View pointerEvents={expanded ? "auto" : "none"} importantForAccessibility={expanded ? "auto" : "no-hide-descendants"}
        style={{ flex: 1, opacity: shown, transform: [{ scale: shown.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }] }}>
        <Glass radius={radius.full} style={{ height: size.tabBar, padding: space.caption, borderRadius: radius.full, boxShadow: `0 4px 14px ${colours.glassShadow}` }}>
          <View accessibilityRole="tablist" style={{ flex: 1, flexDirection: "row" }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
            {width > 0 ? (
              <Animated.View style={{ position: "absolute", top: 0, bottom: 0, width: each, borderRadius: radius.full, borderWidth: 1, borderColor: colours.glassEdge, borderTopColor: colours.glassHighlight, backgroundColor: colours.glassFillStrong, transform: [{ translateX: x }] }} />
            ) : null}
            {items.map((item, index) => (
              <View key={item.key} ref={tourTarget(item.key)} collapsable={false} style={{ flex: 1 }}>
              <Press accessibilityRole="tab" accessibilityLabel={item.label} accessibilityState={{ selected: index === selected }} onPress={() => onSelect(index)}
                outer={{ flex: 1 }} style={{ height: "100%", alignItems: "center", justifyContent: "center", gap: space.hair }}>
                <Icon name={item.icon} colour={index === selected ? "brand" : "inkSecondary"} />
                <Txt kind="nav" colour={index === selected ? "brand" : "inkSecondary"} maxFontSizeMultiplier={1.1} numberOfLines={1}>{item.label}</Txt>
              </Press>
              </View>
            ))}
          </View>
        </Glass>
      </Animated.View>
      {onLog ? (
        <Animated.View style={{ transform: [{ scale: shown.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1] }) }] }}>
          <View ref={tourTarget("log")} collapsable={false}>
          <Press accessibilityLabel="Log workout" onPress={onLog} style={{ width: size.tabBar, height: size.tabBar, borderRadius: radius.full, alignItems: "center", justifyContent: "center", backgroundColor: colours.brand, boxShadow: `0 6px 18px ${colours.brandSoft}` }}>
            <Icon name="plus" size={icon.large} colour="onBrand" />
          </Press>
          </View>
        </Animated.View>
      ) : null}
    </View>
  );
}
