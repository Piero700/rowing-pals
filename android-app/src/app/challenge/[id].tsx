import { useLocalSearchParams } from "expo-router";
import { ChallengeScreen } from "@/challenges/ChallengeScreen";

export default function Route() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ChallengeScreen id={id} />;
}
