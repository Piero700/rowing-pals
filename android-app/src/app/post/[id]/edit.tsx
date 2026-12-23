import { useLocalSearchParams } from "expo-router";
import { EditPost } from "@/log/EditPost";

export default function EditPostRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <EditPost key={id} id={id} />;
}
