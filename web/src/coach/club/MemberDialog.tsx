import { useId, useRef, useState } from "react";
import { GroupedCard } from "../../components/GroupedCard";
import { SeriesChoice } from "../calendar/SeriesChoice";
import { RowerAvatar } from "../rowers/RowerAvatar";
import { capitalised } from "../rules/capitalised";
import { assignableRoles, canMakeCoach, canRemove, clubRoleLabel, type ClubRole } from "../rules/clubRole";
import { useDialog } from "../shared/useDialog";
import type { ClubPerson } from "./clubService";

/** "Senior · joined Sep 2025" (ClubMemberSheet.detail). */
export function memberDetail(person: ClubPerson): string {
  const parts = [person.isRower ? capitalised(person.category) : "Doesn’t row"];
  if (person.clubJoinedAt) {
    const joined = new Date(person.clubJoinedAt);
    if (!Number.isNaN(joined.getTime())) parts.push(`joined ${joined.toLocaleDateString("en-GB", { month: "short", year: "numeric" })}`);
  }
  return parts.join(" · ");
}

/** A member's dialog in Manage club (ClubMemberSheet, decisions 25, 39): who they are and when they joined; their club
 * role, only the roles you may give them; Make coach for the owner and co-owners; Remove from club when you rank above
 * them. Role and coach changes wait for Done; Cancel drops them. */
export function MemberDialog({
  person, myRole, isMe, onSave, onRemove, onClose,
}: {
  person: ClubPerson;
  myRole: ClubRole;
  /** True when this is the signed-in member's own dialog (an owner can coach). */
  isMe: boolean;
  onSave: (role: ClubRole | null, isCoach: boolean | null) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const heading = useId();
  const root = useRef<HTMLDivElement>(null);
  const [role, setRole] = useState<ClubRole>(person.role);
  const [isCoach, setIsCoach] = useState(person.isCoach);
  const [confirmingRemove, setConfirmingRemove] = useState(false);
  useDialog(root, onClose, { active: !confirmingRemove });

  const roles = isMe ? [] : assignableRoles(myRole, person.role);
  return (
    <div className="pe-scrim">
      <div ref={root} className="pe-dialog cm-dialog" role="dialog" aria-modal="true" aria-labelledby={heading}>
        <div className="bt-add-head">
          <button type="button" className="pe-text-button" onClick={onClose}>Cancel</button>
          <h2 id={heading}>Member</h2>
          <button
            type="button"
            className="pe-text-button pe-text-button-bold"
            onClick={() => {
              onSave(role !== person.role ? role : null, isCoach !== person.isCoach ? isCoach : null);
              onClose();
            }}
          >
            Done
          </button>
        </div>

        <div className="cm-identity">
          <RowerAvatar name={person.displayName} large />
          <div className="cm-who">
            <div className="cm-name">{person.displayName}</div>
            <div className="cm-detail num">{memberDetail(person)}</div>
          </div>
        </div>

        {roles.length > 0 && (
          <div className="pe-group">
            <h3 className="pe-heading">Club role</h3>
            <GroupedCard>
              <div className="pe-segments" role="radiogroup" aria-label="Club role">
                {roles.map((r) => (
                  <button key={r} type="button" role="radio" aria-checked={role === r} className="pe-segment" onClick={() => setRole(r)}>
                    {clubRoleLabel(r)}
                  </button>
                ))}
              </div>
            </GroupedCard>
            <p className="cal-note">Admins answer join requests and invite members. Co-owners also change roles and edit the club.</p>
          </div>
        )}

        {canMakeCoach(myRole) && (
          <div className="pe-group">
            <h3 className="pe-heading">Coaching</h3>
            <GroupedCard>
              <label className="grouped-row cm-toggle">
                <span className="cm-who">
                  <span className="grouped-row-label">Make coach</span>
                  <span className="cm-detail">Sees every member’s training, sets erg sessions and takes the register.</span>
                </span>
                <input type="checkbox" checked={isCoach} onChange={(e) => setIsCoach(e.target.checked)} />
              </label>
            </GroupedCard>
            <p className="cal-note">Coaching is separate from club roles: being a coach adds no member-management powers, and being an admin adds no coaching powers.</p>
          </div>
        )}

        {!isMe && canRemove(myRole, person.role) && (
          <button type="button" className="pe-dialog-button pe-dialog-button-destructive cm-remove" onClick={() => setConfirmingRemove(true)}>
            Remove from club
          </button>
        )}
      </div>
      {confirmingRemove && (
        <SeriesChoice
          title={`Remove ${person.displayName}?`}
          message="Their posts, metres and PBs stay theirs. They can ask to join again."
          choices={[{ label: "Remove", destructive: true, onChoose: () => { onRemove(); onClose(); } }]}
          dismissLabel="Cancel"
          onDismiss={() => setConfirmingRemove(false)}
        />
      )}
    </div>
  );
}
