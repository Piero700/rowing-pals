import type { RegisterMark } from "../rules/calendarTypes";
import { MARK_LABEL, MARK_ORDER, type RegisterRowData } from "./registerModel";

/** One rower on the register: what they said and did, any earlier change to their mark, and Present · Late · Absent ·
 * Excused as four buttons (one tap each). */
export function RegisterRow({ row, mark, onMark }: { row: RegisterRowData; mark: RegisterMark | undefined; onMark: (mark: RegisterMark) => void }) {
  const name = row.member.displayName;
  return (
    <li className="reg-row">
      <div className="reg-who">
        <span className="av-avatar" aria-hidden="true">{name.charAt(0)}</span>
        <div className="reg-text">
          <span className="reg-name">{name}</span>
          <span className="reg-line num">{row.line}</span>
          {row.changeLine && <span className="reg-line num">{row.changeLine}</span>}
        </div>
        {row.isSuggested && mark === "present" && <span className="av-cox reg-suggested">Suggested</span>}
      </div>
      <div className="reg-marks" role="radiogroup" aria-label={`${name}'s mark`}>
        {MARK_ORDER.map((m) => (
          <button key={m} type="button" role="radio" aria-checked={mark === m} className="pe-segment" onClick={() => onMark(m)}>
            {MARK_LABEL[m]}
          </button>
        ))}
      </div>
    </li>
  );
}
