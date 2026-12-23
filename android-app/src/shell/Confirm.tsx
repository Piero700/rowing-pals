import { useAction } from "@/auth/useAction";
import { DestructiveButton, TextButton } from "@/design/Buttons";
import { Sheet } from "@/design/Sheet";
import { Txt } from "@/design/Txt";

/** Asks before something that can't be undone, and stays open to say so if it fails. */
export function Confirm({ title, body, action, cancel = "Cancel", onConfirm, onClose }: { title: string; body: string; action: string; cancel?: string; onConfirm: () => Promise<void>; onClose: () => void }) {
  const { busy, error, run } = useAction();
  return (
    <Sheet title={title} onClose={onClose}>
      <Txt colour="inkSecondary">{body}</Txt>
      {error ? <Txt colour="error">{error}</Txt> : null}
      <DestructiveButton title={action} busy={busy} onPress={() => void run(onConfirm)} />
      <TextButton title={cancel} disabled={busy} onPress={onClose} />
    </Sheet>
  );
}
