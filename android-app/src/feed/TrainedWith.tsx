import { router } from "expo-router";
import { Txt } from "@/design/Txt";
import type { Tag } from "./post";

const firstName = (name: string) => name.split(" ")[0];

/** "with Amy, Ben and Cat"; the Feed stops at three names once there are more than four. */
export function TrainedWith({ tags, everyone = false }: { tags: readonly Tag[]; everyone?: boolean }) {
  if (tags.length === 0) return null;
  const shown = everyone || tags.length <= 4 ? tags : tags.slice(0, 3);
  const hidden = tags.length - shown.length;
  const total = shown.length + (hidden > 0 ? 1 : 0);
  const after = (index: number) => (index === total - 1 ? "" : index === total - 2 ? " and " : ", ");
  return (
    <Txt kind="meta" colour="inkSecondary">
      {"with "}
      {shown.map((tag, index) => (
        <Txt key={tag.user_id} kind="meta" colour="inkSecondary">
          <Txt kind="metaStrong" accessibilityRole="link" accessibilityLabel={`${tag.profiles.display_name}. Open profile`} onPress={() => router.push(`/rower/${tag.user_id}`)}>{firstName(tag.profiles.display_name)}</Txt>
          {after(index)}
        </Txt>
      ))}
      {hidden > 0 ? `${hidden} others` : null}
    </Txt>
  );
}
