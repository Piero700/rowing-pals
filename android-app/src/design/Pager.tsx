import { useState, type ReactNode } from "react";
import { FlatList, View } from "react-native";
import { useColours } from "./theme";
import { radius, size, space } from "./tokens";

type Props<Item> = { items: readonly Item[]; keyOf: (item: Item) => string; render: (item: Item, index: number, width: number) => ReactNode; start?: number; onPage?: (index: number) => void; dotsBottom?: number; dotsName?: string; scrollEnabled?: boolean };

/** Side-by-side pages with dots when there is more than one. Fills the box it is given. */
export function Pager<Item>({ items, keyOf, render, start = 0, onPage, dotsBottom = space.gap, dotsName = "Photo", scrollEnabled = true }: Props<Item>) {
  const [{ width, height }, setBox] = useState({ width: 0, height: 0 });
  const [page, setPage] = useState(start);
  const turn = (x: number) => {
    const next = Math.round(x / width);
    if (next === page || next < 0 || next >= items.length) return;
    setPage(next);
    onPage?.(next);
  };
  return (
    <View style={{ flex: 1 }} onLayout={(e) => setBox(e.nativeEvent.layout)}>
      {width > 0 ? (
        <FlatList data={items} keyExtractor={keyOf} horizontal pagingEnabled nestedScrollEnabled scrollEnabled={scrollEnabled && items.length > 1} showsHorizontalScrollIndicator={false} initialScrollIndex={start}
          getItemLayout={(_, index) => ({ length: width, offset: width * index, index })} scrollEventThrottle={16} onScroll={(e) => turn(e.nativeEvent.contentOffset.x)}
          renderItem={({ item, index }) => <View style={{ width, height }}>{render(item, index, width)}</View>} />
      ) : null}
      {items.length > 1 ? <Dots count={items.length} current={page} bottom={dotsBottom} name={dotsName} /> : null}
    </View>
  );
}

function Dots({ count, current, bottom, name }: { count: number; current: number; bottom: number; name: string }) {
  const colours = useColours();
  return (
    <View pointerEvents="none" accessibilityLabel={`${name} ${current + 1} of ${count}`} style={{ position: "absolute", bottom, alignSelf: "center", flexDirection: "row", gap: space.chip, paddingHorizontal: space.tight, paddingVertical: space.caption, borderRadius: radius.full, backgroundColor: colours.scrim }}>
      {Array.from({ length: count }, (_, index) => (
        <View key={index} style={{ width: size.dot, height: size.dot, borderRadius: radius.full, backgroundColor: index === current ? colours.onPhoto : colours.onPhotoFaint }} />
      ))}
    </View>
  );
}
