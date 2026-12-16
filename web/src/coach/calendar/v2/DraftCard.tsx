import { CalIcon } from "../CalIcons";
import type { FormDraft } from "./FormPanel";
import { LOOK } from "./sessionLook";

/** Where the session in the form will go: a dashed card on its day (decision 136). */
export function DraftCard({ draft }: { draft: FormDraft }) {
  return (
    <div className="wb-card wb-card-draft" data-draft="">
      <span className="wb-card-top">
        <CalIcon name={LOOK[draft.look].icon} className="wb-icon" />
        {draft.start && <span className="wb-time num">{draft.start}</span>}
        <span className="wb-kind">{draft.id === null ? "New" : "Moving here"}</span>
      </span>
      <span className="wb-title">{draft.title}</span>
    </div>
  );
}
