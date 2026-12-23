import { useLocalSearchParams } from "expo-router";
import { EventScreen } from "@/calendar/EventScreen";

export default function Route() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <EventScreen id={id} />;
}
