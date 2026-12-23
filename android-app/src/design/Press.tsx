import { useRef, type ReactNode } from "react";
import { Animated, Pressable, type PressableProps, type StyleProp, type ViewStyle } from "react-native";
import { motion } from "./tokens";
import { useReduceMotion } from "./useReduceMotion";

type Props = Omit<PressableProps, "style" | "children"> & { style?: StyleProp<ViewStyle>; outer?: StyleProp<ViewStyle>; children?: ReactNode };

/** Anything that can be tapped: it shrinks a little under the finger. `outer` places it; `style` draws it. */
export function Press({ style, outer, children, disabled, ...rest }: Props) {
  const scale = useRef(new Animated.Value(1)).current;
  const still = useReduceMotion();
  const to = (value: number) => {
    if (!still) Animated.timing(scale, { toValue: value, duration: 120, useNativeDriver: true }).start();
  };
  return (
    <Pressable accessibilityRole="button" disabled={disabled} accessibilityState={{ disabled: disabled === true, ...rest.accessibilityState }} {...rest}
      onPressIn={() => to(motion.press)} onPressOut={() => to(1)} style={outer}>
      <Animated.View style={[style, { transform: [{ scale }] }]}>{children}</Animated.View>
    </Pressable>
  );
}
