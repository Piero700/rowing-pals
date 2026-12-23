import { useLocalSearchParams } from "expo-router";
import { PbHistory } from "@/profile/PbHistory";

export default function PbHistoryRoute() {
  const { key, rower } = useLocalSearchParams<{ key: string; rower?: string }>();
  return <PbHistory testKey={key} rower={rower ?? null} />;
}
