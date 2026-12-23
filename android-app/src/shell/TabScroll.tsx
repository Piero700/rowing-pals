import { useCallback, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { RefreshControl, ScrollView, View, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { useColours } from "@/design/theme";
import { size, space } from "@/design/tokens";
import { forgetViewer } from "@/lib/viewer";
import { trackBar } from "./barVisibility";
import { useReselect } from "./reselect";
import { TabHeader } from "./TabHeader";

type Props = { tab: string; title: string; actions?: ReactNode; onRefresh: () => Promise<void>; onScrolled?: (y: number) => void; overlay?: ReactNode; children: ReactNode };

/** A tab's screen: its title, then everything that scrolls under the tab bar. Pulling down, or tapping the tab again, reloads. */
export function TabScroll({ tab, title, actions, onRefresh, onScrolled, overlay, children }: Props) {
  const colours = useColours();
  const [pulling, setPulling] = useState(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const refresh = useCallback(async () => {
    forgetViewer();
    await onRefresh();
  }, [onRefresh]);
  useReselect(tab, useCallback(() => {
    scroll.current?.scrollTo({ y: 0 });
    void refresh();
  }, [refresh]));
  const pull = async () => {
    setPulling(true);
    await refresh();
    setPulling(false);
  };
  const scrolled = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    trackBar(event);
    onScrolled?.(event.nativeEvent.contentOffset.y);
  };
  return (
    <View style={{ flex: 1, backgroundColor: colours.ground }}>
      <TabHeader title={title}>{actions}</TabHeader>
      <ScrollView ref={scroll} onScroll={scrolled} scrollEventThrottle={16} keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ width: "100%", maxWidth: size.formMax, alignSelf: "center", gap: space.loose, paddingHorizontal: space.screen, paddingBottom: size.tabBar + size.tabBottom + space.section }}
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={() => void pull()} colors={[colours.onBrand]} progressBackgroundColor={colours.brand} tintColor={colours.brand} />}>
        {children}
      </ScrollView>
      {overlay}
    </View>
  );
}
