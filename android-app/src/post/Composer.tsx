import { useState } from "react";
import { TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Glass } from "@/design/Glass";
import { Icon } from "@/design/Icon";
import { Press } from "@/design/Press";
import { useColours } from "@/design/theme";
import { radius, size, space, type } from "@/design/tokens";
import { Txt } from "@/design/Txt";

type Props = { canComment: boolean; error: string | null; onSend: (text: string) => Promise<boolean> };

/** The box at the bottom of a post, or why there isn't one. */
export function Composer({ canComment, error, onSend }: Props) {
  const colours = useColours();
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const ready = draft.trim() !== "" && !sending;
  const send = async () => {
    if (!ready) return;
    setSending(true);
    if (await onSend(draft)) setDraft("");
    setSending(false);
  };
  return (
    <View style={{ width: "100%", maxWidth: size.formMax, alignSelf: "center", gap: space.chip, paddingHorizontal: space.screen, paddingTop: space.tight, paddingBottom: space.loose + insets.bottom, backgroundColor: colours.ground }}>
      {error ? <Txt kind="meta" colour="error" accessibilityLiveRegion="polite">{error}</Txt> : null}
      {canComment ? (
        <Glass radius={radius.composer} style={{ flexDirection: "row", alignItems: "center", minHeight: size.composer, paddingLeft: space.screen, paddingRight: space.chip }}>
          <TextInput accessibilityLabel="Comment" placeholder="Say something…" placeholderTextColor={colours.inkFaint} value={draft} onChangeText={setDraft} multiline maxLength={2000}
            style={[type.body, { flex: 1, maxHeight: size.chart, color: colours.ink, paddingVertical: space.tight }]} />
          <Press accessibilityLabel="Send comment" disabled={!ready} onPress={() => void send()} hitSlop={space.caption}
            style={{ width: size.sendButton, height: size.sendButton, borderRadius: radius.full, alignItems: "center", justifyContent: "center", backgroundColor: ready ? colours.brand : colours.brandSoft }}>
            <Icon name="send" colour={ready ? "onBrand" : "brand"} />
          </Press>
        </Glass>
      ) : (
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.tight }}>
          <Icon name="eye" colour="inkSecondary" />
          <Txt kind="meta" colour="inkSecondary" style={{ flex: 1 }}>You can see this as their coach. Only people they share it with can comment or react.</Txt>
        </View>
      )}
    </View>
  );
}
