import { BlurTargetView } from "expo-blur";
import { router, Tabs } from "expo-router";
import { createRef, useRef, useState, useEffect, type ComponentRef, type RefObject } from "react";
import type { View } from "react-native";
import { GlassBackdrop } from "@/design/Glass";
import { usePostEvents } from "@/lib/postEvents";
import { currentViewer } from "@/lib/viewer";
import { barVisibility } from "@/shell/barVisibility";
import { tellReselected } from "@/shell/reselect";
import { TabBar, type TabItem } from "@/shell/TabBar";
import { FirstRunTour } from "@/tour/FirstRunTour";

const TABS: readonly TabItem[] = [
  { key: "index", label: "Feed", icon: "home" },
  { key: "rankings", label: "Rankings", icon: "rankings" },
  { key: "calendar", label: "Calendar", icon: "calendar" },
  { key: "profile", label: "Profile", icon: "profile" },
];
type Target = RefObject<ComponentRef<typeof View> | null>;

export default function TabsLayout() {
  const [isRower, setIsRower] = useState(true);
  const targets = useRef(new Map<string, Target>()).current;
  const targetFor = (tab: string): Target => {
    const target = targets.get(tab) ?? createRef();
    targets.set(tab, target);
    return target;
  };
  const checkRower = () => void currentViewer().then((viewer) => setIsRower(viewer.isRower), () => undefined);
  useEffect(checkRower, []);
  usePostEvents((event) => {
    if (event.kind === "clubChanged") checkRower();
  });
  return (
    <>
    <Tabs
      screenOptions={{ headerShown: false }}
      screenLayout={({ children, route }) => <BlurTargetView ref={targetFor(route.name)} style={{ flex: 1 }}>{children}</BlurTargetView>}
      tabBar={({ state }) => {
        const route = state.routes[state.index].name;
        return (
          <GlassBackdrop.Provider value={targetFor(route)}>
            <TabBar items={TABS} selected={TABS.findIndex((tab) => tab.key === route)} onLog={isRower ? () => router.push("/log") : null}
              onSelect={(index) => {
                barVisibility.show();
                const { key } = TABS[index];
                if (key === route) tellReselected(key);
                else router.navigate(key === "index" ? "/" : `/${key}`);
              }} />
          </GlassBackdrop.Provider>
        );
      }}>
      {TABS.map((tab) => <Tabs.Screen key={tab.key} name={tab.key} />)}
    </Tabs>
    <FirstRunTour isRower={isRower} />
    </>
  );
}
