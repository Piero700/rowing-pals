import { useRef, useState, type ComponentRef } from "react";
import { ScrollView, View } from "react-native";
import { raceBoatLayout } from "@web/coach/boats/drawing/raceBoatLayout";
import { scrollTargetFor } from "@web/coach/boats/drawing/SidewaysBoatStrip";
import type { BoatSetup } from "@web/coach/rules/boatType";
import { useColours } from "@/design/theme";
import { radius, size, space } from "@/design/tokens";
import { BoatDrawing } from "./BoatDrawing";

type Props = { setup: BoatSetup; names: ReadonlyMap<number, string>; colour: string | null; mySeat?: number | null };

/** A boat that scrolls sideways when it's longer than the screen, opening on your seat, with a thin bar for where you are along it. */
export function BoatStrip({ setup, names, colour, mySeat = null }: Props) {
  const colours = useColours();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const hasCentred = useRef(false);
  const [width, setWidth] = useState(0);
  const [offset, setOffset] = useState(0);
  const layout = raceBoatLayout({ type: setup.type, highlightSeat: mySeat, minWidth: width });
  const spare = layout.width - width;
  const centre = () => {
    if (hasCentred.current || width === 0) return;
    hasCentred.current = true;
    const x = mySeat === null ? null : layout.centreOfSeat(mySeat);
    if (x !== null && spare > 1) scroll.current?.scrollTo({ x: scrollTargetFor(x, width, layout.width), animated: false });
  };
  const thumb = (width * width) / Math.max(layout.width, 1);
  return (
    <View style={{ gap: space.caption }} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      {width > 0 ? (
        <ScrollView ref={scroll} horizontal nestedScrollEnabled showsHorizontalScrollIndicator={false} scrollEnabled={spare > 1} scrollEventThrottle={16} onContentSizeChange={centre}
          onScroll={(event) => setOffset(event.nativeEvent.contentOffset.x)} style={{ borderRadius: radius.comment, height: layout.height }}>
          <BoatDrawing boat={{ setup, names, colour }} highlightSeat={mySeat} minWidth={width} />
        </ScrollView>
      ) : null}
      {width > 0 && spare > 1 ? (
        <View importantForAccessibility="no-hide-descendants" style={{ height: size.stripBar, borderRadius: radius.full, backgroundColor: colours.raised }}>
          <View style={{ height: "100%", width: thumb, borderRadius: radius.full, backgroundColor: colours.inkSecondary, transform: [{ translateX: (Math.min(Math.max(offset, 0), spare) / spare) * (width - thumb) }] }} />
        </View>
      ) : null}
    </View>
  );
}
