import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { IconButton } from "@/design/Buttons";
import { useColours } from "@/design/theme";
import { size, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";

type Props = { eyebrow?: string; title: string; note?: string | null; onBack?: () => void; backLabel?: string; children: ReactNode; foot?: ReactNode };

/** The page every sign-in and setup step sits on. `foot` stays at the bottom, above the keyboard. */
export function AuthFrame({ eyebrow, title, note, onBack, backLabel = "Back", children, foot }: Props) {
  const colours = useColours();
  const insets = useSafeAreaInsets();
  const width = { width: "100%", maxWidth: size.formMax, alignSelf: "center" } as const;
  return (
    <KeyboardAvoidingView behavior={Platform.OS === "android" ? "height" : undefined} style={{ flex: 1, backgroundColor: colours.ground, paddingTop: insets.top }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[width, { flexGrow: 1, gap: space.section, padding: space.page, paddingBottom: space.page + (foot ? 0 : insets.bottom) }]}>
        {onBack ? <View style={{ alignSelf: "flex-start" }}><IconButton name="chevronLeft" label={backLabel} onPress={onBack} /></View> : null}
        <View style={{ gap: space.tight, paddingTop: onBack ? 0 : space.page }}>
          {eyebrow ? <Txt kind="metaStrong" colour="brand">{eyebrow}</Txt> : null}
          <Txt kind="title" accessibilityRole="header">{title}</Txt>
          {note ? <Txt colour="inkSecondary">{note}</Txt> : null}
        </View>
        {children}
      </ScrollView>
      {foot ? <View style={[width, { gap: space.tight, paddingHorizontal: space.page, paddingTop: space.loose, paddingBottom: space.screen + insets.bottom }]}>{foot}</View> : null}
    </KeyboardAvoidingView>
  );
}
