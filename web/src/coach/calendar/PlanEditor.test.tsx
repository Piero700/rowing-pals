import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import type { PlanItem, PracticeKind } from "../rules/calendarTypes";
import { PlanEditor } from "./PlanEditor";
import { newEntry, type PlanEntry } from "./practiceEditorModel";

const squat = (name: string): PlanItem => ({ type: "exercise", name, sets: 4, reps: 6, unit: "reps", load: { kind: "percent", value: 70 }, note: null });
const erg: PlanItem = { type: "erg", measure: "time", value: 1_200_000, rate: 20, note: null };

let latest: { plan: PlanEntry[]; rounds: number } = { plan: [], rounds: 1 };
function Host({ kind, items = [], rounds = 1 }: { kind: PracticeKind; items?: PlanItem[]; rounds?: number }) {
  const [plan, setPlan] = useState<PlanEntry[]>(() => items.map(newEntry));
  const [r, setRounds] = useState(rounds);
  latest = { plan, rounds: r };
  return <PlanEditor kind={kind} plan={plan} rounds={r} onPlan={setPlan} onRounds={setRounds} />;
}
const names = () => latest.plan.map((e) => (e.item.type === "exercise" ? e.item.name : "Erg"));

describe("the plan", () => {
  it("planReorderWithButtons", () => {
    render(<Host kind="weights" items={[squat("Back squat"), squat("Deadlift"), squat("Core")]} />);
    fireEvent.click(screen.getAllByRole("button", { name: "Move down" })[0]);
    expect(names()).toEqual(["Deadlift", "Back squat", "Core"]);
    fireEvent.click(screen.getAllByRole("button", { name: "Move up" })[2]);
    expect(names()).toEqual(["Deadlift", "Core", "Back squat"]);
  });

  it("theFirstCannotMoveUpAndTheLastCannotMoveDown", () => {
    render(<Host kind="weights" items={[squat("Back squat"), squat("Deadlift")]} />);
    expect(screen.getAllByRole("button", { name: "Move up" })[0]).toBeDisabled();
    expect(screen.getAllByRole("button", { name: "Move down" })[1]).toBeDisabled();
  });

  it("roundsLimited", () => {
    render(<Host kind="mixed" items={[erg]} rounds={19} />);
    const rounds = screen.getByRole("group", { name: "Rounds" });
    for (let i = 0; i < 5; i++) fireEvent.click(within(rounds).getByRole("button", { name: "More rounds" }));
    expect(latest.rounds).toBe(20);
    expect(within(rounds).getByRole("button", { name: "More rounds" })).toBeDisabled();
    for (let i = 0; i < 30; i++) fireEvent.click(within(rounds).getByRole("button", { name: "Fewer rounds" }));
    expect(latest.rounds).toBe(1);
  });

  it("roundsAreForMixedOnly", () => {
    render(<Host kind="weights" items={[squat("Back squat")]} />);
    expect(screen.queryByRole("group", { name: "Rounds" })).not.toBeInTheDocument();
  });

  it("ergPiecesAreForMixedOnly", () => {
    const weights = render(<Host kind="weights" />);
    expect(screen.getByRole("button", { name: "Add exercise" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add erg piece" })).not.toBeInTheDocument();
    weights.unmount();
    render(<Host kind="mixed" />);
    expect(screen.getByRole("button", { name: "Add erg piece" })).toBeInTheDocument();
  });

  it("showsEachItemWithItsDetail", () => {
    render(<Host kind="mixed" items={[squat("Back squat"), erg]} />);
    expect(screen.getByText("4 × 6 · 70%")).toBeInTheDocument();
    expect(screen.getByText("20:00 · rate 20")).toBeInTheDocument();
    expect(screen.getAllByText("Erg").length).toBeGreaterThan(0);
  });

  it("anEmptyPlanSaysSo", () => {
    const a = render(<Host kind="weights" />);
    expect(screen.getByText("No exercises yet")).toBeInTheDocument();
    a.unmount();
    render(<Host kind="mixed" />);
    expect(screen.getByText("No exercises or erg pieces yet")).toBeInTheDocument();
  });

  it("addsAnExerciseFromAQuickPickWithItsLoad", () => {
    render(<Host kind="weights" />);
    fireEvent.click(screen.getByRole("button", { name: "Add exercise" }));
    expect(screen.getByRole("button", { name: "Done" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Deadlift" }));
    fireEvent.click(screen.getByRole("radio", { name: "kg" }));
    fireEvent.change(screen.getByLabelText("Weight"), { target: { value: "600" } });
    expect(screen.getByText("Enter a weight between 0.5 and 500 kg.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Done" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Weight"), { target: { value: "100" } });
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(latest.plan.map((e) => e.item)).toEqual([
      { type: "exercise", name: "Deadlift", sets: 3, reps: 8, unit: "reps", load: { kind: "kg", value: 100 }, note: null },
    ]);
  });

  it("changesAndRemovesAnItem", () => {
    render(<Host kind="weights" items={[squat("Back squat"), squat("Core")]} />);
    fireEvent.click(screen.getByRole("button", { name: /Core/ }));
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Plank" } });
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(names()).toEqual(["Back squat", "Plank"]);
    fireEvent.click(screen.getByRole("button", { name: /Plank/ }));
    fireEvent.click(screen.getByRole("button", { name: "Remove exercise" }));
    expect(names()).toEqual(["Back squat"]);
  });

  it("addsATimedErgPieceTypedAsDigits", () => {
    render(<Host kind="mixed" />);
    fireEvent.click(screen.getByRole("button", { name: "Add erg piece" }));
    fireEvent.change(screen.getByLabelText("Time"), { target: { value: "2000" } });
    fireEvent.change(screen.getByLabelText("Rate"), { target: { value: "13" } });
    expect(screen.getByText("Invalid rate: enter a rate between 14 and 50.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Done" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Rate"), { target: { value: "20" } });
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(latest.plan.map((e) => e.item)).toEqual([{ type: "erg", measure: "time", value: 1_200_000, rate: 20, note: null }]);
  });

  it("cancelLeavesThePlanAsItWas", () => {
    render(<Host kind="weights" items={[squat("Back squat")]} />);
    fireEvent.click(screen.getByRole("button", { name: "Add exercise" }));
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Lunges" } });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(names()).toEqual(["Back squat"]);
  });
});
