import { useLocalSearchParams } from "expo-router";
import { PracticeScreen } from "@/calendar/PracticeScreen";

export default function Route() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <PracticeScreen id={id} />;
}
