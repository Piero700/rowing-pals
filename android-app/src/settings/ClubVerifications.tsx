import { useCallback, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { useAction } from "@/auth/useAction";
import { clubChanged } from "@/club/membership";
import { Group, GroupButton, GroupRow } from "@/design/Grouped";
import { Page } from "@/design/Page";
import { useColours } from "@/design/theme";
import { space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { useLoad } from "@/lib/useLoad";
import { ClubName } from "@/people/ClubName";
import { Confirm } from "@/shell/Confirm";
import { decideVerification, loadVerifications, type Decision, type VerificationRequest } from "./settingsService";

const DATE_LABELS: Record<VerificationRequest["status"], string> = { pending: "Asked", approved: "Verified", declined: "Declined", none: "Tag removed" };

/** For whoever runs Rowing Pals: clubs asking for the verified tag. */
export function ClubVerifications() {
  const colours = useColours();
  const { data, error, reload } = useLoad(useCallback(loadVerifications, []));
  const { busy, error: failed, run } = useAction();
  const [removing, setRemoving] = useState<VerificationRequest | null>(null);
  const decide = async (request: VerificationRequest, decision: Decision) => {
    await decideVerification(request.club_id, decision);
    clubChanged();
    await reload();
  };
  const groups = [
    { title: `Waiting · ${data?.filter((one) => one.status === "pending").length ?? 0}`, requests: data?.filter((one) => one.status === "pending") ?? [] },
    { title: "Decided", requests: data?.filter((one) => one.status !== "pending") ?? [] },
  ].filter((group) => group.requests.length > 0);
  const problem = failed ?? error;
  return (
    <Page title="Club verifications" onRefresh={reload}>
      {problem ? <Txt kind="meta" colour="error">{problem}</Txt> : null}
      {!data && !error ? <ActivityIndicator color={colours.ink} /> : null}
      {data?.length === 0 ? <Txt colour="inkSecondary">No clubs have asked to be verified yet. When a club owner applies in Settings, it shows here.</Txt> : null}
      {groups.map((group) => (
        <View key={group.title} style={{ gap: space.loose }}>
          <Txt kind="section" colour="inkSecondary" accessibilityRole="header">{group.title}</Txt>
          {group.requests.map((request) => <Card key={request.club_id} request={request} busy={busy} onDecide={(decision) => (decision === "remove" ? setRemoving(request) : void run(() => decide(request, decision)))} />)}
        </View>
      ))}
      {removing ? <Confirm title="Remove the verified tag?" body={`${removing.club_name} loses the tag beside its name. You can approve it again later.`} action="Remove" onClose={() => setRemoving(null)}
        onConfirm={async () => {
          await decide(removing, "remove");
          setRemoving(null);
        }} /> : null}
    </Page>
  );
}

function Card({ request, busy, onDecide }: { request: VerificationRequest; busy: boolean; onDecide: (decision: Decision) => void }) {
  const fact = (label: string, value: string) => <GroupRow label={label}><Txt colour="inkSecondary" numberOfLines={1}>{value}</Txt></GroupRow>;
  const on = new Date(request.decided_at ?? request.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  return (
    <Group>
      <GroupRow label="Club"><ClubName club={{ name: request.club_name, is_verified: request.is_verified }} kind="detail" /></GroupRow>
      {request.location ? fact("Where", request.location) : null}
      {fact("Members", String(request.member_count))}
      {request.requested_by_name ? fact("Asked by", [request.requested_by_name, request.requested_by_username ? `@${request.requested_by_username}` : null].filter(Boolean).join(" · ")) : null}
      {fact(DATE_LABELS[request.status], on)}
      {request.message ? <Txt style={{ padding: space.card }}>{request.message}</Txt> : null}
      {request.status !== "approved" ? <GroupButton title="Approve" disabled={busy} onPress={() => onDecide("approve")} /> : null}
      {request.status === "pending" ? <GroupButton title="Decline" destructive disabled={busy} onPress={() => onDecide("decline")} /> : null}
      {request.status === "approved" ? <GroupButton title="Remove the verified tag" destructive disabled={busy} onPress={() => onDecide("remove")} /> : null}
    </Group>
  );
}
