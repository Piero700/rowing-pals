import { useLocalSearchParams } from "expo-router";
import { WaterSessionScreen } from "@/calendar/WaterSessionScreen";

export default function Route() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <WaterSessionScreen id={id} />;
}
