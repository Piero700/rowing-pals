import { useState } from "react";
import { isOldEnough, TOO_YOUNG_MESSAGE } from "@web/rules/age";
import { deleteMyAccount, saveBirthDate } from "@web/setup/setupService";
import { AuthFrame } from "@/auth/AuthFrame";
import { startingBirthDate } from "@/auth/SignInFlow";
import { useAction } from "@/auth/useAction";
import { DestructiveButton, PrimaryButton, TextButton } from "@/design/Buttons";
import { DateField } from "@/design/DateField";
import { Group } from "@/design/Grouped";
import { Sheet } from "@/design/Sheet";
import { Txt } from "@/design/Txt";
import { getSupabase } from "@/lib/supabase";

export function BirthDateStep({ onDone }: { onDone: () => Promise<void> }) {
  const [date, setDate] = useState<string | null>(null);
  const [tooYoung, setTooYoung] = useState(false);
  const { busy, error, run } = useAction();
  const save = () => {
    if (!date) return;
    if (!isOldEnough(date, new Date())) return setTooYoung(true);
    void run(async () => {
      await saveBirthDate(getSupabase(), date);
      await onDone();
    });
  };
  const remove = () => run(async () => {
    await deleteMyAccount(getSupabase());
    await onDone();
  });
  return (
    <AuthFrame title="Your date of birth" note="Rowing Pals is for people 13 and over. Only you and your club’s coaches can see it, and under 18 your account starts private.">
      <Group><DateField label="Date of birth" value={date} onChange={setDate} startAt={startingBirthDate()} max={new Date()} /></Group>
      {error ? <Txt colour="error">{error}</Txt> : null}
      <PrimaryButton title="Continue" onPress={save} busy={busy} disabled={!date} />
      {tooYoung ? (
        <Sheet title={TOO_YOUNG_MESSAGE} onClose={() => setTooYoung(false)}>
          <Txt colour="inkSecondary">If the date is right, your account and everything in it will be deleted. This can’t be undone.</Txt>
          <PrimaryButton title="Change date" onPress={() => setTooYoung(false)} disabled={busy} />
          <DestructiveButton title="Delete my account" onPress={remove} busy={busy} />
          {error ? <Txt colour="error">{error}</Txt> : null}
        </Sheet>
      ) : null}
    </AuthFrame>
  );
}
