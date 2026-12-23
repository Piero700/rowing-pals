import { useLocalSearchParams } from "expo-router";
import { RowerProfile } from "@/profile/ProfileScreen";

export default function RowerRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <RowerProfile key={id} id={id} />;
}
