import { useCallback, useMemo } from "react";
import { ActivityIndicator } from "react-native";
import { PrimaryButton } from "@/design/Buttons";
import { MessageCard } from "@/design/MessageCard";
import { goBack, Page } from "@/design/Page";
import { useColours } from "@/design/theme";
import { useLoad } from "@/lib/useLoad";
import { loadPostToEdit } from "./editPost";
import { ReviewScreen } from "./ReviewScreen";
import type { ReviewStart } from "./useReview";

/** Edit post: Review, opened over a post you made. */
export function EditPost({ id }: { id: string }) {
  const colours = useColours();
  const { data, error, reload } = useLoad(useCallback(() => loadPostToEdit(id), [id]));
  const start = useMemo<ReviewStart | null>(() => data && { photos: [], selfie: null, isLive: false, workout: null, editing: data }, [data]);
  if (start) return <ReviewScreen start={start} onBack={goBack} onPosted={goBack} />;
  return (
    <Page title="Edit post">
      {error ? <MessageCard title="Couldn’t load the post" body={error}><PrimaryButton title="Try again" onPress={() => void reload()} /></MessageCard> : <ActivityIndicator accessibilityLabel="Loading your post" color={colours.ink} />}
    </Page>
  );
}
