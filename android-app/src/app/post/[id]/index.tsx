import { useLocalSearchParams } from "expo-router";
import { PostScreen } from "@/post/PostScreen";

export default function PostRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <PostScreen key={id} id={id} />;
}
