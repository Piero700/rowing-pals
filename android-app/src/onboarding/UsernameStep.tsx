import { useState } from "react";
import { View } from "react-native";
import { problem } from "@web/rules/username";
import { setUsername } from "@web/setup/setupService";
import { AuthFrame } from "@/auth/AuthFrame";
import { suggestedUsername } from "@/auth/signUp";
import { useAction } from "@/auth/useAction";
import { UsernameNote, useUsernameFree } from "@/auth/UsernameNote";
import { PrimaryButton } from "@/design/Buttons";
import { Group, GroupField, GroupNote } from "@/design/Grouped";
import { space } from "@/design/tokens";
import { getSupabase } from "@/lib/supabase";

export function UsernameStep({ name, onDone }: { name: string; onDone: () => Promise<void> }) {
  const [text, setText] = useState(() => (name ? suggestedUsername(name) : ""));
  const free = useUsernameFree(text);
  const { busy, error, run } = useAction();
  const save = () => run(async () => {
    await setUsername(getSupabase(), text);
    await onDone();
  });
  return (
    <AuthFrame title="Choose a username" note="It shows as @username on your profile, people can find you by it, and you can sign in with it instead of your email.">
      <View style={{ gap: space.tight }}>
        <Group>
          <GroupField placeholder="Username" value={text} onChangeText={setText} autoCapitalize="none" autoCorrect={false} autoFocus />
        </Group>
        {text ? <UsernameNote text={text} free={free} /> : <GroupNote>Letters, numbers, full stops and underscores; 3 to 20 characters.</GroupNote>}
        {error ? <GroupNote error>{error}</GroupNote> : null}
      </View>
      <PrimaryButton title="Continue" onPress={save} busy={busy} disabled={problem(text) !== null || free === false} />
    </AuthFrame>
  );
}
