import { useLocalSearchParams } from "expo-router";
import { SquadEdit } from "@/club/Squads";

export default function Squad() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  return <SquadEdit id={id ?? null} />;
}
