import { router } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { clubTotal, contributors, kindLabel, squadRows, targetRows, type SquadRow } from "@web/coach/rules/challengeRules";
import { days, metres, when } from "@web/coach/rules/challengeText";
import { PrimaryButton } from "@/design/Buttons";
import { Group } from "@/design/Grouped";
import { Icon } from "@/design/Icon";
import { MessageCard } from "@/design/MessageCard";
import { Page } from "@/design/Page";
import { Press } from "@/design/Press";
import { icon, size, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { plural } from "@/lib/format";
import { useLoad } from "@/lib/useLoad";
import { Bar, Card, Heading, Kind } from "./ChallengeBits";
import { loadChallenge } from "./challengeService";

type Loaded = NonNullable<Awaited<ReturnType<typeof loadChallenge>>>;

export function ChallengeScreen({ id }: { id: string }) {
  const { data, error, busy, reload } = useLoad(useCallback(() => loadChallenge(id), [id]));
  return (
    <Page title="Challenge" onRefresh={reload}>
      {error ? <MessageCard title="Couldn’t load the challenge" body={error}><PrimaryButton title="Try again" onPress={() => void reload()} /></MessageCard>
        : data ? <Body loaded={data} /> : busy ? <ActivityIndicator accessibilityLabel="Loading" /> : <MessageCard title="It’s gone" body="This challenge is no longer there." />}
    </Page>
  );
}

function explanation({ challenge }: Loaded): string {
  const goal = challenge.targetM === null ? "the total" : metres(challenge.targetM);
  if (challenge.kind === "target") return `Everyone aims for ${goal} on the erg. Metres on the leaderboards count, as in Rankings.`;
  if (challenge.kind === "club_total") return `The club rows ${goal} together. Every rower’s metres on the leaderboards count.`;
  return "Squads race on metres per rower, so a bigger squad doesn’t win by size. Metres on the leaderboards count.";
}

function Body({ loaded }: { loaded: Loaded }) {
  const { challenge, standings, viewer } = loaded;
  const target = challenge.targetM ?? 0;
  const mine = standings.find((row) => row.userId === viewer.userId);
  const people = challenge.kind === "target" ? targetRows(standings, target) : contributors(standings).map((standing, _, all) => ({ standing, progress: standing.metres / Math.max(all[0].metres, 1), isDone: false }));
  const total = clubTotal(standings);
  return (
    <>
      <View style={{ gap: space.chip }}>
        <Kind text={kindLabel(challenge.kind)} />
        <Txt kind="name" accessibilityRole="header">{challenge.title}</Txt>
        <Txt kind="metaStrong" colour="inkSecondary">{`${days(challenge)} · ${when(challenge)}`}</Txt>
        <Txt kind="meta" colour="inkSecondary">{explanation(loaded)}</Txt>
      </View>
      {challenge.kind === "target" && mine ? <Total title={mine.metres >= target ? "You’ve done it" : "You"} done={mine.metres} target={target} /> : null}
      {challenge.kind === "club_total" ? <Total title={total >= target ? "Done together" : "The club"} done={total} target={target} isMine={false} note={mine ? `Your share: ${metres(mine.metres)}` : undefined} /> : null}
      {challenge.kind === "squads" ? <Squads rows={squadRows(standings, loaded.squads, challenge.squadIds)} me={viewer.userId} /> : (
        <View style={{ gap: space.tight }}>
          <Heading title={challenge.kind === "target" ? "Rowers" : "Who’s rowed it"} side={challenge.kind === "target" ? `${people.filter((row) => row.isDone).length} of ${people.length} done` : plural(people.length, "rower")} />
          {people.length === 0 ? <Txt kind="meta" colour="inkSecondary">Nobody’s rowed any of it yet.</Txt> : (
            <Group>
              {people.map(({ standing, progress, isDone }, index) => (
                <Press key={standing.userId} onPress={() => router.push({ pathname: "/rower/[id]", params: { id: standing.userId } })} style={{ gap: space.chip, paddingHorizontal: space.card, paddingVertical: space.gap }}
                  accessibilityLabel={`${index + 1}, ${standing.userId === viewer.userId ? "you" : standing.displayName}, ${metres(standing.metres)}${isDone ? ", done" : ""}`}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: space.tight }}>
                    <Txt colour="inkSecondary" style={{ minWidth: size.rankColumn }}>{index + 1}</Txt>
                    <Txt kind={standing.userId === viewer.userId ? "row" : "detail"} numberOfLines={1} style={{ flexShrink: 1 }}>{standing.userId === viewer.userId ? "You" : standing.displayName}</Txt>
                    {isDone ? <Icon name="checkCircle" size={icon.small} colour="success" /> : null}
                    <Txt kind="row" style={{ flex: 1, textAlign: "right" }}>{metres(standing.metres)}</Txt>
                  </View>
                  <Bar fraction={progress} isDone={isDone} isMine={standing.userId === viewer.userId} />
                </Press>
              ))}
            </Group>
          )}
        </View>
      )}
    </>
  );
}

function Total({ title, done, target, isMine, note }: { title: string; done: number; target: number; isMine?: boolean; note?: string }) {
  return (
    <Card>
      <Txt kind="metaStrong" colour={done >= target ? "success" : "inkSecondary"}>{title}</Txt>
      <Txt kind="name">{`${metres(done)} of ${metres(target)}`}</Txt>
      <Bar fraction={done / Math.max(target, 1)} isDone={done >= target} isMine={isMine} />
      {note ? <Txt kind="meta" colour="inkSecondary">{note}</Txt> : null}
    </Card>
  );
}

function Squads({ rows, me }: { rows: readonly SquadRow[]; me: string }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <View style={{ gap: space.tight }}>
      <Heading title="Squads" />
      {rows.map((squad, index) => {
        const isMine = squad.members.some((member) => member.userId === me);
        const isOpen = open === squad.id;
        return (
          <Card key={squad.id}>
            <Press accessibilityState={{ expanded: isOpen }} accessibilityHint={isOpen ? "Hides its rowers" : "Shows its rowers"} onPress={() => setOpen(isOpen ? null : squad.id)} style={{ gap: space.chip }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: space.tight }}>
                <Txt colour="inkSecondary">{index + 1}</Txt>
                <Txt kind="row" numberOfLines={1} style={{ flex: 1 }}>{squad.name}</Txt>
                <Txt kind="row">{`${metres(squad.perRowerM)} a rower`}</Txt>
                <Icon name={isOpen ? "chevronDown" : "chevronRight"} size={icon.small} colour="inkFaint" />
              </View>
              <Bar fraction={squad.perRowerM / Math.max(rows[0].perRowerM, 1)} isMine={isMine} />
              <Txt kind="label" colour="inkSecondary">{`${metres(squad.totalM)} in all · ${plural(squad.members.length, "rower")}${isMine ? " · your squad" : ""}`}</Txt>
            </Press>
            {isOpen ? squad.members.map((member) => (
              <View key={member.userId} style={{ flexDirection: "row", justifyContent: "space-between", gap: space.tight }}>
                <Txt kind="meta" numberOfLines={1} style={{ flexShrink: 1 }}>{member.displayName}</Txt>
                <Txt kind="meta" colour="inkSecondary">{metres(member.metres)}</Txt>
              </View>
            )) : null}
          </Card>
        );
      })}
    </View>
  );
}
