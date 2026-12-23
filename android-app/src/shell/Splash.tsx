import { ActivityIndicator, View } from "react-native";
import { PrimaryButton } from "@/design/Buttons";
import { useColours } from "@/design/theme";
import { size, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";

/** While the first check runs, or when it couldn't. */
export function Splash({ error, onRetry }: { error: string | null; onRetry: () => void }) {
  const colours = useColours();
  return (
    <View style={{ flex: 1, justifyContent: "center", gap: space.screen, padding: space.page, backgroundColor: colours.ground }}>
      {error ? (
        <View style={{ width: "100%", maxWidth: size.formMax, alignSelf: "center", gap: space.screen }}>
          <Txt style={{ textAlign: "center" }} colour="inkSecondary">{error}</Txt>
          <PrimaryButton title="Try again" onPress={onRetry} />
        </View>
      ) : <ActivityIndicator accessibilityLabel="Loading" color={colours.ink} />}
    </View>
  );
}
