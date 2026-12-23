import { router } from "expo-router";
import type { ReactNode } from "react";
import { ScrollView, View } from "react-native";
import { KeyboardAvoidingView, Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { IconButton } from "./Buttons";
import { useColours } from "./theme";
import { size, space } from "./tokens";
import { Txt } from "./Txt";

export function goBack(): void {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}

/** A pushed screen: Back, its name, an optional action on the right, then its content. */
export function Page({ title, action, children, onBack = goBack, footer }: { title: string; action?: ReactNode; children: ReactNode; onBack?: () => void; footer?: ReactNode }) {
  const colours = useColours();
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView behavior={Platform.OS === "android" ? "height" : undefined} style={{ flex: 1, backgroundColor: colours.ground, paddingTop: insets.top }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.gap, minHeight: size.header, paddingHorizontal: space.screen }}>
        <IconButton name="chevronLeft" label="Back" onPress={onBack} />
        <Txt kind="heading" numberOfLines={1} accessibilityRole="header" style={{ flex: 1 }}>{title}</Txt>
        {action}
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ width: "100%", maxWidth: size.formMax, alignSelf: "center", gap: space.section, padding: space.screen, paddingBottom: space.group + insets.bottom }}>
        {children}
      </ScrollView>
      {footer}
    </KeyboardAvoidingView>
  );
}
