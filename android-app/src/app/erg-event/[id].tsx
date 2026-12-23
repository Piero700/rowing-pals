import { useLocalSearchParams } from "expo-router";
import { ErgEventScreen } from "@/challenges/ErgEventScreen";

export default function Route() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ErgEventScreen id={id} />;
}
