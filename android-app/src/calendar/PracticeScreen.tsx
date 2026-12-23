import { useCallback, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { canAnswer, canCheckIn, dayLabel, repeatCaption } from "@web/coach/rules/calendarRules";
import type { PracticeAnswer } from "@web/coach/rules/calendarTypes";
import { detail, heading, note, title } from "@web/coach/rules/planRules";
import { saveErrorMessage } from "@web/week/saveErrorMessage";
import { checkIn, MovedError, respond } from "@web/week/weekService";
import { Card } from "@/challenges/ChallengeBits";
import { PrimaryButton } from "@/design/Buttons";
import { Group } from "@/design/Grouped";
import { Hint } from "@/design/Hint";
import { Icon } from "@/design/Icon";
import { MessageCard } from "@/design/MessageCard";
import { Page } from "@/design/Page";
import { icon as iconSize, size, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { clock } from "@/lib/dates";
import { tellPosts } from "@/lib/postEvents";
import { getSupabase } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import { loadPractice, markMeans, markName, titleOf, type PracticePage } from "./calendarService";
import { AnswerSection, DateBlock, Fact, PageSection } from "./PageBits";

export function PracticeScreen({ id }: { id: string }) {
  const { data, error, busy, reload } = useLoad(useCallback(() => loadPractice(id), [id]));
  return (
    <Page title="Practice" onRefresh={reload}>
      {error ? <MessageCard title="Couldn’t load this practice" body={error}><PrimaryButton title="Try again" onPress={() => void reload()} /></MessageCard> : null}
      {data ? <Body page={data} reload={reload} /> : busy ? <ActivityIndicator accessibilityLabel="Loading" /> : null}
    </Page>
  );
}

function Body({ page, reload }: { page: PracticePage; reload: () => Promise<void> }) {
  const { practice, mark } = page;
  const now = new Date();
  const repeats = repeatCaption(practice);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ on: "answer" | "checkIn"; text: string } | null>(null);
  const run = async (on: "answer" | "checkIn", act: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await act();
      tellPosts({ kind: "calendarChanged" });
      await reload();
    } catch (e) {
      setError({ on, text: e instanceof MovedError ? "This session has changed since you opened it, so your answer wasn’t saved. Look at it again, then answer." : saveErrorMessage(e) });
      if (e instanceof MovedError) await reload();
    } finally {
      setBusy(false);
    }
  };
  // The answer tapped shows while it saves.
  const [tapped, setTapped] = useState<{ answer: PracticeAnswer; reason: string } | null>(null);
  const save = (answer: PracticeAnswer, reason: string) => {
    setTapped({ answer, reason });
    void run("answer", () => respond(getSupabase(), practice.id, answer, reason, practice.startsAt)).then(() => setTapped(null));
  };
  const isOpen = canAnswer(practice, now);
  return (
    <>
      <Card>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.loose, paddingBottom: space.caption }}>
          <DateBlock date={practice.startsAt} />
          <View style={{ flex: 1 }}>
            <Txt kind="name" accessibilityRole="header">{titleOf(practice)}</Txt>
            <Txt kind="meta" colour="inkSecondary">{`${dayLabel(practice.startsAt)} · ${repeats ? `Weekly · ${repeats}` : "One-off"}`}</Txt>
          </View>
        </View>
        <Fact icon="clock">{`${clock(practice.startsAt)}–${clock(practice.endsAt)}`}</Fact>
        {practice.place ? <Fact icon="pin">{practice.place}</Fact> : null}
        {page.setBy ? <Fact icon="people">{`Set by ${page.setBy}`}</Fact> : null}
      </Card>
      {practice.plan.length ? (
        <Group header={heading(practice)}>
          {practice.plan.map((item, index) => (
            <View key={index} style={{ gap: space.hair, minHeight: size.row, justifyContent: "center", paddingHorizontal: space.card, paddingVertical: space.tight }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", gap: space.tight }}>
                <Txt kind="row" style={{ flexShrink: 1 }}>{title(item)}</Txt>
                <Txt colour="inkSecondary" style={{ flexShrink: 0 }}>{detail(item)}</Txt>
              </View>
              {note(item) ? <Txt kind="label" colour="inkSecondary">{note(item)}</Txt> : null}
            </View>
          ))}
        </Group>
      ) : null}
      {practice.cancelled ? <Txt colour="inkSecondary">Your coach cancelled this practice.</Txt> : (
        <>
          <PageSection title="Your answer">
            {page.crewQuestion && isOpen ? <Txt>{page.crewQuestion}</Txt> : null}
            <AnswerSection label="Your answer" held={tapped ?? page.answer} canAnswer={isOpen} busy={busy} error={error?.on === "answer" ? error.text : null} onSave={save} closed="This practice has started, so your answer can’t change now." />
          </PageSection>
          <PageSection title="On the day">
            {page.checkedInAt ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: space.tight }}>
                <Icon name="checkCircle" size={iconSize.regular} colour="success" />
                <Txt kind="row" colour="success">{`Checked in at ${clock(page.checkedInAt)}`}</Txt>
              </View>
            ) : (
              <>
                <PrimaryButton title="Check in" disabled={!canCheckIn(practice, now)} busy={busy && !tapped} onPress={() => void run("checkIn", () => checkIn(getSupabase(), practice.id))} />
                {error?.on === "checkIn" ? <Txt kind="meta" colour="error" accessibilityLiveRegion="polite">{error.text}</Txt> : null}
                <Txt kind="meta" colour="inkSecondary">{now > practice.endsAt ? "Check-in closed when the session ended." : "Check-in opens 30 minutes before the start."}</Txt>
              </>
            )}
          </PageSection>
        </>
      )}
      <PageSection title="Coach’s mark">
        {mark ? (
          <Card>
            <View style={{ flexDirection: "row", alignItems: "center", gap: space.loose }}>
              <View style={{ flex: 1 }}>
                <Txt kind="row">{markName[mark.mark]}</Txt>
                <Txt kind="label" colour="inkSecondary">{`${mark.by ? `Marked by ${mark.by} · ` : "Marked "}${dayLabel(mark.setAt)}, ${clock(mark.setAt)}`}</Txt>
              </View>
              {markMeans(mark.mark) ? <Txt kind="metaStrong" colour={markMeans(mark.mark) === "Counts" ? "success" : "error"}>{markMeans(mark.mark)}</Txt> : null}
            </View>
          </Card>
        ) : <Txt colour="inkSecondary">No mark yet.</Txt>}
        {mark?.isFromLastPractice ? <Txt kind="meta" colour="inkSecondary">This shows the last practice.</Txt> : null}
        <Hint kind="meta">Your coach’s mark always counts over your own answer.</Hint>
      </PageSection>
    </>
  );
}
