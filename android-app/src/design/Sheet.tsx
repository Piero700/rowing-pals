import type { ReactNode } from "react";
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColours } from "./theme";
import { radius, size, space } from "./tokens";
import { Txt } from "./Txt";

/** A panel from the bottom of the screen. Back, or a tap outside it, closes it. */
export function Sheet({ title, onClose, children }: { title?: string; onClose: () => void; children: ReactNode }) {
  const colours = useColours();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  return (
    <Modal transparent visible animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, justifyContent: "flex-end" }}>
        <Pressable accessibilityLabel="Close" accessibilityRole="button" onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: colours.scrim }]} />
        <View accessibilityViewIsModal style={{ maxHeight: height * 0.9, borderTopLeftRadius: radius.feedCard, borderTopRightRadius: radius.feedCard, backgroundColor: colours.ground }}>
          <View style={{ alignSelf: "center", width: size.rowIcon, height: space.caption, borderRadius: radius.full, marginTop: space.tight, backgroundColor: colours.line }} />
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: space.screen, padding: space.section, paddingBottom: space.section + insets.bottom }}>
            {title ? <Txt kind="heading" accessibilityRole="header">{title}</Txt> : null}
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
