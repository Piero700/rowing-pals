import { useState } from "react";
import { clubForCode } from "@web/setup/setupService";
import { useAction } from "@/auth/useAction";
import { PrimaryButton } from "@/design/Buttons";
import { Group, GroupField } from "@/design/Grouped";
import { Sheet } from "@/design/Sheet";
import { Txt } from "@/design/Txt";
import { getSupabase } from "@/lib/supabase";

type Props = { onFound: (club: { id: string; name: string }, code: string) => Promise<void> | void; onClose: () => void };

/** Asks for a club's code and finds the club; a wrong code is said here, where it can be put right. */
export function InviteCodeSheet({ onFound, onClose }: Props) {
  const [code, setCode] = useState("");
  const { busy, error, run } = useAction();
  const find = () => run(async () => {
    const client = getSupabase();
    const text = code.trim();
    const id = await clubForCode(client, text);
    const { data } = await client.from("clubs").select("name").eq("id", id).maybeSingle();
    await onFound({ id, name: data?.name ?? "this club" }, text);
  });
  return (
    <Sheet title="Have an invite code?" onClose={onClose}>
      <Txt colour="inkSecondary">Enter the code a club admin shared with you.</Txt>
      <Group><GroupField placeholder="Invite code" value={code} onChangeText={setCode} autoCapitalize="characters" autoCorrect={false} autoFocus onSubmitEditing={() => code.trim() && void find()} /></Group>
      {error ? <Txt kind="meta" colour="error">{error}</Txt> : null}
      <PrimaryButton title="Join" busy={busy} disabled={!code.trim()} onPress={() => void find()} />
    </Sheet>
  );
}
