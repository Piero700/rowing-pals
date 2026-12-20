import { useState } from "react";
import { GoCard } from "./GoCard";
import { GoLink } from "./GoLink";
import { PaidSheet } from "./PaidSheet";
import type { ToDo } from "./todo";

export interface ToDoActions {
  busyId: string | null;
  errors: Record<string, string>;
  onSaysPaid: (feeId: string, how: string) => Promise<boolean>;
  onAnswer: (feeId: string, yes: boolean) => Promise<boolean>;
}

function OweRow({ item, actions }: { item: Extract<ToDo, { kind: "owe" }>; actions: ToDoActions }) {
  const [paying, setPaying] = useState(false);
  const { fee } = item;
  const busy = actions.busyId === fee.id;
  return (
    <div className="week-row go-todo-row">
      <p className="go-todo-title">
        <span>{fee.title}</span> <span className={`num ${item.overdue ? "go-warn" : "go-sec"}`}>{item.amount}</span>
      </p>
      {item.line && <p className="week-sub">{item.line}</p>}
      {!paying && (
        <div className="go-buttons">
          <button className="go-action go-action-main" type="button" disabled={busy} onClick={() => setPaying(true)}>I’ve paid</button>
          <GoLink className="go-action" to={`/fee/${fee.id}`}>How to pay</GoLink>
        </div>
      )}
      {paying && (
        <PaidSheet
          title={fee.title}
          busy={busy}
          onCancel={() => setPaying(false)}
          onSend={(how) => void actions.onSaysPaid(fee.id, how).then((ok) => ok && setPaying(false))}
        />
      )}
      {actions.errors[fee.id] && <p className="form-error week-error" role="alert">{actions.errors[fee.id]}</p>}
    </div>
  );
}

function SignupRow({ item, actions }: { item: Extract<ToDo, { kind: "signup" }>; actions: ToDoActions }) {
  const { fee } = item;
  const busy = actions.busyId === fee.id;
  return (
    <div className="week-row go-todo-row">
      <p className="go-todo-title">
        <span>{fee.title}</span> {item.amount && <span className="num go-sec">{item.amount}</span>}
      </p>
      {item.line && <p className="week-sub">{item.line}</p>}
      <div className="go-buttons">
        <button className="go-action" type="button" disabled={busy || item.full} onClick={() => void actions.onAnswer(fee.id, true)}>I want a place</button>
        <button className="go-action go-action-plain" type="button" disabled={busy} onClick={() => void actions.onAnswer(fee.id, false)}>Not this time</button>
      </div>
      {actions.errors[fee.id] && <p className="form-error week-error" role="alert">{actions.errors[fee.id]}</p>}
    </div>
  );
}

function OrderRow({ item }: { item: Extract<ToDo, { kind: "order" }> }) {
  return (
    <div className="week-row go-todo-row">
      <p className="go-todo-title"><span>{item.fee.title}</span></p>
      {item.line && <p className="week-sub">{item.line}</p>}
      <div className="go-buttons">
        <GoLink className="go-action" to={`/fee/${item.fee.id}`}>Choose what you want</GoLink>
      </div>
    </div>
  );
}

function ToDoRow({ item, actions }: { item: ToDo; actions: ToDoActions }) {
  switch (item.kind) {
    case "owe":
      return <OweRow item={item} actions={actions} />;
    case "signup":
      return <SignupRow item={item} actions={actions} />;
    case "order":
      return <OrderRow item={item} />;
    case "contact":
      return (
        <GoLink className="go-link-row" to="/safety">
          <span>Add an emergency contact</span>
          <span className="go-row-value go-brand">Add</span>
        </GoLink>
      );
    case "br":
      return (
        <GoLink className="go-link-row" to="/safety">
          <span>British Rowing no. <span className="go-sec">· you need it to race</span></span>
          <span className="go-row-value go-brand">Add</span>
        </GoLink>
      );
    case "swim":
      return (
        <div className="go-link-row">
          <span>Swim test</span>
          <span className="go-row-value go-faint">{item.category === "novice" ? "Ask your novice captain" : "Ask your captain"}</span>
        </div>
      );
  }
}

const keyOf = (item: ToDo) => ("fee" in item ? `${item.kind}-${item.fee.id}` : item.kind);

/** Money owed, sign-ups and missing details, each with one tap, at the top of the rower’s week. */
export function ToDoCard({ items, notice, actions }: { items: ToDo[]; notice: string | null; actions: ToDoActions }) {
  if (items.length === 0 && !notice) return null;
  return (
    <section className="week-day go-todo" aria-labelledby="go-todo-heading">
      <h2 className="week-day-heading num" id="go-todo-heading">{items.length > 0 ? `To do · ${items.length}` : "To do"}</h2>
      {items.length > 0 && (
        <GoCard>
          {items.map((item) => <ToDoRow key={keyOf(item)} item={item} actions={actions} />)}
        </GoCard>
      )}
      {notice && <p className="form-notice" role="status">{notice}</p>}
    </section>
  );
}
