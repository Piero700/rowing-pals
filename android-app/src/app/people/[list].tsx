import { useLocalSearchParams } from "expo-router";
import { PeopleScreen } from "@/people/PeopleScreen";

export default function Follows() {
  const { list, id } = useLocalSearchParams<{ list: string; id?: string }>();
  return <PeopleScreen key={`${list}-${id}`} list={list === "following" ? "following" : "followers"} of={id} />;
}
