import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { KeyboardAvoidingView, Platform, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { IconButton } from "./Buttons";
import { useColours } from "./theme";
import { size, space } from "./tokens";
import { Txt } from "./Txt";

export function goBack(): void {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}

/** A pushed screen: Back, its name, an optional action on the right, then its content. Pulling down reloads it if `onRefresh` is given. */
export function Page({ title, action, children, onBack = goBack, footer, onRefresh }: { title: string; action?: ReactNode; children: ReactNode; onBack?: () => void; footer?: ReactNode; onRefresh?: () => Promise<void> }) {
  const colours = useColours();
  const insets = useSafeAreaInsets();
  const [pulling, setPulling] = useState(false);
  const pull = async () => {
    setPulling(true);
    await onRefresh?.();
    setPulling(false);
  };
  return (
    <KeyboardAvoidingView behavior={Platform.OS === "android" ? "height" : undefined} style={{ flex: 1, backgroundColor: colours.ground, paddingTop: insets.top }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.gap, minHeight: size.header, paddingHorizontal: space.screen }}>
        <IconButton name="chevronLeft" label="Back" onPress={onBack} />
        <Txt kind="heading" numberOfLines={1} accessibilityRole="header" style={{ flex: 1 }}>{title}</Txt>
        {action}
      </View>
      <ScrollView refreshControl={onRefresh ? <RefreshControl refreshing={pulling} onRefresh={() => void pull()} colors={[colours.onBrand]} progressBackgroundColor={colours.brand} tintColor={colours.brand} /> : undefined}
        keyboardShouldPersistTaps="handled" contentContainerStyle={{ width: "100%", maxWidth: size.formMax, alignSelf: "center", gap: space.section, padding: space.screen, paddingBottom: space.group + insets.bottom }}>
        {children}
      </ScrollView>
      {footer}
    </KeyboardAvoidingView>
  );
}
