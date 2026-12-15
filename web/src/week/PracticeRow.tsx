import { Fragment, useState } from "react";
import { timeText } from "../rules/calendar";
import type { PracticeAnswer, WeekItem } from "./buildWeek";
import { AnswerNote } from "./AnswerNote";
import { ComingLine } from "./ComingLine";
import { ReasonSheet } from "./ReasonSheet";

type Item = Extract<WeekItem, { kind: "practice" }>;

export function PracticeRow({
  item,
  started,
  notes = false,
  error,
  busy,
  onAnswer,
  onCheckIn,
}: {
  item: Item;
  /** The database takes no answer once it has started. */
  started: boolean;
  /** Whether a note can go with Available. */
  notes?: boolean;
  error: string | null;
  busy: boolean;
  onAnswer: (answer: PracticeAnswer | null, reason?: string) => Promise<boolean>;
  onCheckIn: () => void;
}) {
  const { practice } = item;
  const [askingReason, setAskingReason] = useState(false);
  const title = practice.title ?? "Session";
  const where = [practice.place].filter(Boolean).join(" · ");

  return (
    <div className="week-row">
      <div className="week-row-head">
        <span className="week-time">{timeText(practice.startsAt)}</span>
        <span className="week-title">
          {title}
          {where && <span className="week-sub">{where}</span>}
          {item.boats.map((boat) => {
            const seated = boat.detail.startsWith("You’re");
            return (
              <Fragment key={boat.id}>
                <span className={seated ? "week-sub week-sub-brand" : "week-sub"}>{seated ? boat.detail : "Boats planned"}</span>
                {boat.others && <span className="week-sub">{boat.others}</span>}
              </Fragment>
            );
          })}
        </span>
      </div>
      {practice.cancelled ? (
        <p className="week-cancelled">Cancelled</p>
      ) : (
        <>
          {item.crewQuestion && !started && <p className="week-crew-question">{item.crewQuestion}</p>}
          <div className="week-actions">
            <button
              className={`week-pill${item.answer === "going" ? " week-pill-on" : ""}`}
              type="button"
              aria-pressed={item.answer === "going"}
              disabled={busy || started}
              onClick={() => void onAnswer(item.answer === "going" ? null : "going")}
            >
              Available
            </button>
            <button
              className={`week-pill${item.answer === "cant" ? " week-pill-off" : ""}`}
              type="button"
              aria-pressed={item.answer === "cant"}
              disabled={busy || started}
              onClick={() => (item.answer === "cant" ? void onAnswer(null) : setAskingReason(true))}
            >
              Can’t
            </button>
            {item.checkedInText ? (
              <span className="week-checked">{item.checkedInText}</span>
            ) : (
              item.checkInOpen && (
                <button className="week-pill week-pill-on" type="button" disabled={busy} onClick={onCheckIn}>
                  Check in
                </button>
              )
            )}
          </div>
          <div className="week-foot">
            {notes && item.answer === "going" && !started && !askingReason && (
              <AnswerNote title={`Note about ${title}`} note={item.reason} busy={busy} onSave={(note) => onAnswer("going", note)} />
            )}
            {item.coming && <ComingLine coming={item.coming} />}
          </div>
          {started && <p className="week-sub week-closed">This session has started: your answer can’t change now.</p>}
          {askingReason && !started && (
            <ReasonSheet
              title={`Can’t make ${title}`}
              initial={item.answer === "cant" ? (item.reason ?? "") : ""}
              onCancel={() => setAskingReason(false)}
              onSave={(reason) => {
                setAskingReason(false);
                void onAnswer("cant", reason);
              }}
            />
          )}
        </>
      )}
      {error && <p className="form-error week-error" role="alert">{error}</p>}
    </div>
  );
}
