import { useEffect, useRef, useState } from "react";
import { Animated, Pressable, StyleSheet } from "react-native";
import { Glass } from "./Glass";
import { motion, radius, size, space } from "./tokens";
import { Txt } from "./Txt";
import { useReduceMotion } from "./useReduceMotion";

type Props = { options: readonly string[]; selected: number; onSelect: (index: number) => void; label: string; trackRadius?: number; segmentRadius?: number };

export function Segmented({ options, selected, onSelect, label, trackRadius = radius.segmentTrack, segmentRadius = radius.segment }: Props) {
  const [width, setWidth] = useState(0);
  const x = useRef(new Animated.Value(0)).current;
  const still = useReduceMotion();
  const each = width / options.length;
  useEffect(() => {
    if (still) x.setValue(each * selected);
    else Animated.spring(x, { toValue: each * selected, useNativeDriver: true, ...motion.thumb }).start();
  }, [each, selected, still, x]);
  return (
    <Glass radius={trackRadius} style={{ padding: space.hair }}>
      <Animated.View accessibilityRole="tablist" accessibilityLabel={label} style={{ flexDirection: "row" }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 && selected >= 0 ? (
          <Animated.View style={[StyleSheet.absoluteFill, { width: each, transform: [{ translateX: x }] }]}>
            <Glass radius={segmentRadius} selected style={{ flex: 1 }} />
          </Animated.View>
        ) : null}
        {options.map((option, index) => (
          <Pressable key={option} accessibilityRole="tab" accessibilityState={{ selected: index === selected }} onPress={() => index !== selected && onSelect(index)}
            hitSlop={{ top: space.caption, bottom: space.caption }}
            style={{ flex: 1, minHeight: size.segment, alignItems: "center", justifyContent: "center", paddingHorizontal: space.caption }}>
            <Txt kind="metaStrong" colour={index === selected ? "ink" : "inkSecondary"} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{option}</Txt>
          </Pressable>
        ))}
      </Animated.View>
    </Glass>
  );
}
