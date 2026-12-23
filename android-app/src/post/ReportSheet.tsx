import { useState } from "react";
import { useAction } from "@/auth/useAction";
import { PrimaryButton } from "@/design/Buttons";
import { Group, GroupButton } from "@/design/Grouped";
import { Sheet } from "@/design/Sheet";
import { Txt } from "@/design/Txt";
import { getSupabase } from "@/lib/supabase";
import { currentViewer } from "@/lib/viewer";
import { report, REPORT_REASONS } from "./postService";

export type Reported = { session_id: string } | { comment_id: string };

export function ReportSheet({ what, onClose }: { what: Reported; onClose: () => void }) {
  const [sent, setSent] = useState(false);
  const { busy, error, run } = useAction();
  if (sent) {
    return (
      <Sheet title="Report sent" onClose={onClose}>
        <Txt colour="inkSecondary">Thanks. We’ve received your report and will review it.</Txt>
        <PrimaryButton title="Done" onPress={onClose} />
      </Sheet>
    );
  }
  return (
    <Sheet title={`Why are you reporting this ${"session_id" in what ? "post" : "comment"}?`} onClose={onClose}>
      <Group>
        {REPORT_REASONS.map((reason) => (
          <GroupButton key={reason} title={reason} disabled={busy} onPress={() => void run(async () => {
            await report(getSupabase(), (await currentViewer()).userId, what, reason);
            setSent(true);
          })} />
        ))}
      </Group>
      {error ? <Txt colour="error">{error}</Txt> : null}
    </Sheet>
  );
}
