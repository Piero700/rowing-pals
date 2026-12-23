import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { Page } from "@/design/Page";
import { useColours } from "@/design/theme";
import { Txt } from "@/design/Txt";
import { readOnlyAmong } from "@/feed/feedService";
import { getSupabase } from "@/lib/supabase";
import { currentViewer } from "@/lib/viewer";
import { CommentRow } from "@/post/CommentRow";
import { Composer } from "@/post/Composer";
import { ReportSheet } from "@/post/ReportSheet";
import { useComments } from "@/post/useComments";

export default function CommentsRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const colours = useColours();
  const thread = useComments(id);
  const [me, setMe] = useState("");
  const [canComment, setCanComment] = useState(true);
  const [reported, setReported] = useState<string | null>(null);
  useEffect(() => {
    currentViewer().then(async (viewer) => {
      setMe(viewer.userId);
      setCanComment(!(await readOnlyAmong(getSupabase(), viewer, [id])).has(id));
    }, () => undefined);
  }, [id]);
  return (
    <Page title="Comments" footer={<Composer canComment={canComment} error={thread.error} onSend={thread.send} />}>
      {!thread.comments && !thread.error ? <ActivityIndicator accessibilityLabel="Loading" color={colours.ink} /> : null}
      {thread.comments?.length === 0 ? (
        <View>
          <Txt kind="heading">No comments yet.</Txt>
          {canComment ? <Txt colour="inkSecondary">Say something to start the conversation.</Txt> : null}
        </View>
      ) : null}
      {thread.comments?.map((comment) => <CommentRow key={comment.id} comment={comment} onReport={comment.user_id === me ? null : () => setReported(comment.id)} />)}
      {reported ? <ReportSheet what={{ comment_id: reported }} onClose={() => setReported(null)} /> : null}
    </Page>
  );
}
