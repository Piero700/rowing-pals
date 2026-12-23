import { useLocalSearchParams } from "expo-router";
import { TestBoardScreen } from "@/rankings/TestBoardScreen";

export default function Route() {
  const { key } = useLocalSearchParams<{ key: string }>();
  return <TestBoardScreen testKey={key} />;
}
