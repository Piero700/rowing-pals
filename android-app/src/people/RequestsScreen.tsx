import { useState } from "react";
import { ActivityIndicator } from "react-native";
import { messageFor } from "@web/auth/authService";
import { RowButton } from "@/design/Buttons";
import { Group } from "@/design/Grouped";
import { Page } from "@/design/Page";
import { useColours } from "@/design/theme";
import { Txt } from "@/design/Txt";
import { capitalised } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";
import { answerRequest, loadRequests } from "./peopleService";
import { PersonRow } from "./PersonRow";

/** People asking to follow a private account. */
export function RequestsScreen() {
  const colours = useColours();
  const { data, error, reload } = useLoad(loadRequests);
  const [answered, setAnswered] = useState<readonly string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const answer = async (id: string, accept: boolean) => {
    setBusy(id);
    setFailed(null);
    try {
      await answerRequest(id, accept);
      setAnswered((held) => [...held, id]);
    } catch (e) {
      setFailed(messageFor(e));
    } finally {
      setBusy(null);
    }
  };
  const waiting = data?.filter((person) => !answered.includes(person.id));
  const problem = failed ?? error;
  return (
    <Page title="Follow requests" onRefresh={reload}>
      {problem ? <Txt kind="meta" colour="error" accessibilityLiveRegion="polite">{problem}</Txt> : null}
      {!waiting && !problem ? <ActivityIndicator color={colours.ink} /> : null}
      {waiting?.length === 0 ? <Txt colour="inkSecondary" style={{ textAlign: "center" }}>No pending requests.</Txt> : null}
      {waiting && waiting.length > 0 ? (
        <Group>
          {waiting.map((person) => (
            <PersonRow key={person.id} id={person.id} name={person.display_name} detail={person.clubs?.name ?? capitalised(person.category)} isVerified={person.clubs?.is_verified === true}>
              <RowButton title="Decline" prominent={false} disabled={busy !== null} label={`Decline ${person.display_name}`} onPress={() => void answer(person.id, false)} />
              <RowButton title="Accept" disabled={busy !== null} label={`Accept ${person.display_name}`} onPress={() => void answer(person.id, true)} />
            </PersonRow>
          ))}
        </Group>
      ) : null}
    </Page>
  );
}
