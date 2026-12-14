import { SeriesChoice } from "../calendar/SeriesChoice";
import type { ClubPerson } from "./clubService";

/** Which ownership question is open: who to hand over to, whether to make that person the owner, or whether to delete. */
export type OwnershipAsk = null | "pickOwner" | "delete" | { handOverTo: ClubPerson };

/** The three questions behind Hand over ownership and Delete club, shared by the Members section and the new Club page's
 * Owner only card so both word them the same. `ask` is theirs to hold; `onHandOver` and `onDelete` run after the choice. */
export function OwnershipDialogs({ ask, setAsk, others, clubName, onHandOver, onDelete }: {
  ask: OwnershipAsk; setAsk: (ask: OwnershipAsk) => void; others: ClubPerson[]; clubName: string;
  onHandOver: (to: ClubPerson) => void; onDelete: () => void;
}) {
  return (
    <>
      {ask === "pickOwner" && (
        <SeriesChoice
          title="Hand over ownership to…"
          message=""
          choices={others.map((p) => ({ label: p.displayName, onChoose: () => setAsk({ handOverTo: p }) }))}
          dismissLabel="Cancel"
          onDismiss={() => setAsk(null)}
        />
      )}
      {typeof ask === "object" && ask !== null && (
        <SeriesChoice
          title={`Make ${ask.handOverTo.displayName} the owner?`}
          message="They’ll run the club. You’ll stay on as a co-owner and can leave afterwards."
          choices={[{ label: "Hand over", onChoose: () => { const to = ask.handOverTo; setAsk(null); onHandOver(to); } }]}
          dismissLabel="Cancel"
          onDismiss={() => setAsk(null)}
        />
      )}
      {ask === "delete" && (
        <SeriesChoice
          title={`Delete ${clubName}?`}
          message="Everyone in it will be left without a club. Their sessions, metres and PBs stay theirs. This can’t be undone."
          choices={[{ label: "Delete club", destructive: true, onChoose: () => { setAsk(null); onDelete(); } }]}
          dismissLabel="Cancel"
          onDismiss={() => setAsk(null)}
        />
      )}
    </>
  );
}
