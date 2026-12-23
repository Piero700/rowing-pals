import { useLocalSearchParams } from "expo-router";
import { CheckSplits } from "@/post/CheckSplits";

export default function CheckSplitsRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <CheckSplits key={id} id={id} />;
}
