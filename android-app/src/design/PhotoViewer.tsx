import { useState } from "react";
import { Modal, View } from "react-native";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { IconButton } from "./Buttons";
import { Pager } from "./Pager";
import { Photo } from "./Photo";
import { useColours } from "./theme";
import { space } from "./tokens";

const MAX_ZOOM = 5;
const TAP_ZOOM = 2.5;

/** Photos full screen: swipe between them, pinch or double tap to zoom. */
export function PhotoViewer({ urls, start, onClose }: { urls: readonly string[]; start: number; onClose: () => void }) {
  const colours = useColours();
  const insets = useSafeAreaInsets();
  const [zoomed, setZoomed] = useState(false);
  return (
    <Modal visible animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <GestureHandlerRootView style={{ flex: 1, backgroundColor: colours.photoGround }}>
        <Pager items={urls} keyOf={(url) => url} start={start} scrollEnabled={!zoomed} dotsBottom={insets.bottom + space.group}
          render={(url, index) => <ZoomPhoto url={url} label={`Photo ${index + 1} of ${urls.length}`} onZoomed={setZoomed} />} />
        <View style={{ position: "absolute", top: insets.top + space.tight, left: space.screen }}><IconButton name="close" label="Close photo" onPress={onClose} colour="onPhoto" /></View>
      </GestureHandlerRootView>
    </Modal>
  );
}

function ZoomPhoto({ url, label, onZoomed }: { url: string; label: string; onZoomed: (zoomed: boolean) => void }) {
  const [canPan, setCanPan] = useState(false);
  const scale = useSharedValue(1);
  const from = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const fromX = useSharedValue(0);
  const fromY = useSharedValue(0);
  const say = (zoomed: boolean) => {
    setCanPan(zoomed);
    onZoomed(zoomed);
  };
  const settle = (to: number) => {
    "worklet";
    scale.value = withTiming(to);
    from.value = to;
    if (to === 1) {
      x.value = withTiming(0);
      y.value = withTiming(0);
      fromX.value = 0;
      fromY.value = 0;
    }
    scheduleOnRN(say, to > 1);
  };
  const pinch = Gesture.Pinch()
    .onUpdate((event) => {
      scale.value = Math.min(MAX_ZOOM, Math.max(0.8, from.value * event.scale));
    })
    .onEnd(() => settle(Math.max(1, scale.value)));
  const pan = Gesture.Pan().enabled(canPan)
    .onUpdate((event) => {
      x.value = fromX.value + event.translationX;
      y.value = fromY.value + event.translationY;
    })
    .onEnd(() => {
      fromX.value = x.value;
      fromY.value = y.value;
    });
  const doubleTap = Gesture.Tap().numberOfTaps(2).onEnd(() => settle(from.value > 1 ? 1 : TAP_ZOOM));
  const moved = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { translateY: y.value }, { scale: scale.value }] }));
  return (
    <GestureDetector gesture={Gesture.Simultaneous(pinch, pan, doubleTap)}>
      <Animated.View style={[{ flex: 1 }, moved]}><Photo url={url} label={label} fit="contain" style={{ flex: 1, backgroundColor: "transparent" }} /></Animated.View>
    </GestureDetector>
  );
}
