import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { Icon } from "@/design/Icon";
import { Photo } from "@/design/Photo";
import { Press } from "@/design/Press";
import { useColours } from "@/design/theme";
import { icon, radius, size, space } from "@/design/tokens";
import { Txt } from "@/design/Txt";
import { EditedTag } from "@/feed/EditedTag";
import { isEdited, PIECE_NAMES } from "@/feed/post";
import { repsOf } from "@/feed/reps";
import { fullMoment } from "@/lib/dates";
import { duration, metres, pace } from "@/lib/format";
import { usePaceDisplay } from "@/lib/paceDisplay";
import type { PostDetail, TestBanner } from "./postService";
import { RepTable } from "./RepTable";

function Card({ children, accent = false }: { children: ReactNode; accent?: boolean }) {
  const colours = useColours();
  return <View style={{ gap: space.gap, padding: space.card, borderRadius: radius.card, borderWidth: size.hairline, borderColor: accent ? colours.records : colours.cardEdge, backgroundColor: colours.card }}>{children}</View>;
}

export function TestCard({ banner }: { banner: TestBanner }) {
  return (
    <Card accent>
      <Txt kind="metaStrong" colour="records">{`${banner.label} test`}</Txt>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: space.gap }}>
        <Txt kind="groupBest" colour="records">{banner.value}</Txt>
        {banner.isBest ? <Txt colour="inkSecondary">Personal best</Txt> : null}
      </View>
      {banner.places ? <Txt>{banner.places}</Txt> : null}
    </Card>
  );
}

export function TotalsCard({ post }: { post: PostDetail }) {
  const { display } = usePaceDisplay();
  const split = pace(post.avg_split_ms, display);
  return (
    <Card>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.tight }}>
        <Txt kind="section" colour="inkSecondary">Session total</Txt>
        {isEdited(post) ? <EditedTag /> : null}
        <View style={{ flex: 1 }} />
        {!post.photo_verified && post.logged_late ? <Txt kind="label" colour="inkSecondary">Logged later</Txt> : null}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: space.gap }}>
        <Txt kind="name">{metres(post.total_distance_m)}</Txt>
        <Txt colour="inkSecondary">{`${duration(post.total_time_ms)} · ${split}${display === "split" ? " /500m" : ""}`}</Txt>
      </View>
      <Txt kind="meta" colour="inkSecondary">{`Posted ${fullMoment(new Date(post.posted_at))}`}</Txt>
    </Card>
  );
}

export function PiecesCard({ post, photos, onOpenPhoto }: { post: PostDetail; photos: ReadonlyMap<string, string>; onOpenPhoto: (url: string) => void }) {
  const [open, setOpen] = useState(true);
  const { display } = usePaceDisplay();
  return (
    <Card>
      <Press accessibilityLabel={`Split breakdown, ${post.segments.length}`} accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} hitSlop={space.loose} style={{ flexDirection: "row", alignItems: "center", gap: space.chip }}>
        <Txt kind="section" colour="inkSecondary">Split breakdown</Txt>
        <Txt kind="section" colour="inkFaint" style={{ flex: 1 }}>{post.segments.length}</Txt>
        <View style={{ transform: [{ rotate: open ? "180deg" : "0deg" }] }}><Icon name="chevronDown" size={icon.small} colour="inkSecondary" /></View>
      </Press>
      {open ? post.segments.map((piece) => {
        const name = piece.label === "main" && post.workout_label ? post.workout_label : PIECE_NAMES[piece.label];
        const url = piece.monitor_photo_path ? photos.get(piece.monitor_photo_path) ?? null : null;
        const reps = repsOf(piece);
        const facts = [duration(piece.time_ms), `${pace(piece.split_ms, display)}${display === "split" ? " /500m" : ""}`, piece.rate ? `r${Math.round(piece.rate)}` : null].filter(Boolean).join(" · ");
        return (
          <View key={piece.id} style={{ gap: space.chip }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: space.gap }}>
              <Press accessibilityLabel={url ? `Open the ${name} photo` : undefined} disabled={!url} onPress={() => url && onOpenPhoto(url)}><Photo url={url} style={{ width: size.tap, height: size.tap, borderRadius: radius.photoInset }} /></Press>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: "row", gap: space.tight }}>
                  <Txt kind="row" numberOfLines={1} style={{ flex: 1 }}>{name}</Txt>
                  <Txt kind="row">{metres(piece.distance_m)}</Txt>
                </View>
                <Txt kind="meta" colour="inkSecondary">{facts}</Txt>
              </View>
            </View>
            {reps.length > 0 ? <RepTable reps={reps} /> : null}
          </View>
        );
      }) : null}
    </Card>
  );
}
