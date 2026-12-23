import { useLocalSearchParams } from "expo-router";
import { LogScreen } from "@/log/LogScreen";

export default function LogRoute() {
  const { workout } = useLocalSearchParams<{ workout?: string }>();
  return <LogScreen workoutId={workout} />;
}
