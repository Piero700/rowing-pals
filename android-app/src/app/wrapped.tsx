import { useLocalSearchParams } from "expo-router";
import { WrappedScreen } from "@/wrapped/WrappedScreen";

export default function Wrapped() {
  const { term } = useLocalSearchParams<{ term?: string }>();
  return <WrappedScreen termId={term} />;
}
