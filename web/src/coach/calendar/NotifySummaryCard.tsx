import { GroupedCard } from "../../components/GroupedCard";
import { useVersion } from "../version/VersionContext";

/** A small card saying who is notified. New version only: the old editors show nothing here. */
export function NotifySummary({ text }: { text: string }) {
  const { version } = useVersion();
  if (version !== "new") return null;
  return (
    <div className="pe-group">
      <GroupedCard>
        <p className="notify-summary num" aria-live="polite">{text}</p>
      </GroupedCard>
    </div>
  );
}
