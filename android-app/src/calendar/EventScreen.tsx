import { useCallback, useState } from "react";
import { ActivityIndicator } from "react-native";
import { dayText, eventDays } from "@web/coach/rules/calendarRules";
import type { PracticeAnswer } from "@web/coach/rules/calendarTypes";
import { saveErrorMessage } from "@web/week/saveErrorMessage";
import { Card, Kind } from "@/challenges/ChallengeBits";
import { PrimaryButton } from "@/design/Buttons";
import { Hint } from "@/design/Hint";
import { MessageCard } from "@/design/MessageCard";
import { Page } from "@/design/Page";
import { Txt } from "@/design/Txt";
import { tellPosts } from "@/lib/postEvents";
import { useLoad } from "@/lib/useLoad";
import { answerEvent, loadEvent } from "./calendarService";
import { AnswerSection, PageSection } from "./PageBits";

/** A race or event, with Can you race? and a reason only coaches see. */
export function EventScreen({ id }: { id: string }) {
  const { data, error, busy, reload } = useLoad(useCallback(() => loadEvent(id), [id]));
  const [tapped, setTapped] = useState<{ answer: PracticeAnswer; reason: string } | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const save = async (answer: PracticeAnswer, reason: string) => {
    setTapped({ answer, reason });
    setSaveError(null);
    try {
      await answerEvent(id, answer, reason);
      tellPosts({ kind: "calendarChanged" });
      await reload();
    } catch (e) {
      setSaveError(saveErrorMessage(e));
    }
    setTapped(null);
  };
  const event = data?.event;
  const word = event?.kind === "event" ? "event" : "race";
  const isOpen = event ? event.lastDay >= dayText(new Date()) : false;
  const question = word === "race" ? "Can you race?" : "Can you come?";
  return (
    <Page title={event ? (word === "race" ? "Race" : "Event") : ""} onRefresh={reload}>
      {error ? <MessageCard title="Couldn’t load this" body={error}><PrimaryButton title="Try again" onPress={() => void reload()} /></MessageCard> : null}
      {data && event ? (
        <>
          <Card>
            <Kind text={word === "race" ? "Race" : "Event"} />
            <Txt kind="name" accessibilityRole="header">{event.name}</Txt>
            <Txt kind="meta" colour="inkSecondary">{[eventDays(event), event.place, data.forWhom].filter(Boolean).join(" · ")}</Txt>
            {event.note ? <Txt>{event.note}</Txt> : null}
          </Card>
          {event.asksAvailability ? (
            <PageSection title={question}>
              <AnswerSection label={question} held={tapped ?? data.answer} canAnswer={isOpen} busy={tapped !== null} error={saveError} onSave={(answer, reason) => void save(answer, reason)} closed="This has finished, so your answer can’t change now." />
              {isOpen ? <Hint kind="meta">{`You can change your answer until the ${word}. Your coaches see it straight away.`}</Hint> : null}
            </PageSection>
          ) : null}
        </>
      ) : busy ? <ActivityIndicator accessibilityLabel="Loading" /> : null}
    </Page>
  );
}
