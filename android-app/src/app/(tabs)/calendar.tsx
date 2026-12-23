import { ActivityIndicator } from "react-native";
import { CalendarView } from "@/calendar/CalendarView";
import { useCalendar } from "@/calendar/useCalendar";
import { PrimaryButton } from "@/design/Buttons";
import { Notice } from "@/shell/Notice";
import { MessageCard } from "@/design/MessageCard";
import { TabScroll } from "@/shell/TabScroll";

export default function CalendarScreen() {
  const calendar = useCalendar();
  const { data, error, saveError, reload } = calendar;
  return (
    <TabScroll tab="calendar" title="Calendar" onRefresh={reload} overlay={saveError ? <Notice text={saveError} onClose={calendar.dismissError} /> : null}>
      {error ? <MessageCard title="Couldn’t load your calendar" body={error}><PrimaryButton title="Try again" onPress={() => void reload()} /></MessageCard> : null}
      {data ? <CalendarView data={data} calendar={calendar} /> : error ? null : <ActivityIndicator accessibilityLabel="Loading" />}
    </TabScroll>
  );
}
