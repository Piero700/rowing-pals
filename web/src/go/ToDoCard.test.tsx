import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { fee } from "./testFees";
import type { ToDo } from "./todo";
import { ToDoCard } from "./ToDoCard";

const items: ToDo[] = [
  { kind: "owe", fee: fee(), amount: "£120", overdue: true, line: "Was due Fri 11 Dec · Bank transfer" },
  { kind: "signup", fee: fee({ id: "camp", title: "Training camp", kind: "signup", mine: null }), amount: "£185", line: "Sign up by Fri 15 Jan · 6 places left", full: false },
  { kind: "contact" },
  { kind: "swim", category: "novice" },
];

const actions = () => ({ busyId: null, errors: {}, onSaysPaid: vi.fn().mockResolvedValue(true), onAnswer: vi.fn().mockResolvedValue(true) });

it("showsEachJobWithOneTapAsDrawn", () => {
  render(<ToDoCard items={items} notice={null} actions={actions()} />);
  expect(screen.getByRole("heading", { name: "To do · 4" })).toBeInTheDocument();
  expect(screen.getByText("Membership 2026/27")).toBeInTheDocument();
  expect(screen.getByText("£120")).toHaveClass("go-warn");
  expect(screen.getByRole("link", { name: "How to pay" })).toHaveAttribute("href", expect.stringMatching(/\/fee\/f1$/));
  expect(screen.getByRole("button", { name: "I want a place" })).toBeEnabled();
  expect(screen.getByRole("link", { name: /Add an emergency contact/ })).toHaveAttribute("href", expect.stringMatching(/\/safety$/));
  expect(screen.getByText("Ask your novice captain")).toBeInTheDocument();
});

it("iHavePaidAsksHowThenTellsTheTreasurer", async () => {
  const a = actions();
  render(<ToDoCard items={items} notice={null} actions={a} />);
  fireEvent.click(screen.getAllByRole("button", { name: "I’ve paid" })[0]);
  fireEvent.change(screen.getByLabelText("How you paid (optional)"), { target: { value: "Bank transfer" } });
  fireEvent.click(screen.getByRole("button", { name: "I’ve paid" }));
  expect(a.onSaysPaid).toHaveBeenCalledWith("f1", "Bank transfer");
});

it("signUpAnswers", () => {
  const a = actions();
  render(<ToDoCard items={items} notice={null} actions={a} />);
  fireEvent.click(screen.getByRole("button", { name: "Not this time" }));
  expect(a.onAnswer).toHaveBeenCalledWith("camp", false);
});

it("aFullSignUpCannotBeTaken", () => {
  render(<ToDoCard items={[{ ...items[1], full: true } as ToDo]} notice={null} actions={actions()} />);
  expect(screen.getByRole("button", { name: "I want a place" })).toBeDisabled();
});

it("nothingToDoShowsNothing", () => {
  const { container } = render(<ToDoCard items={[]} notice={null} actions={actions()} />);
  expect(container).toBeEmptyDOMElement();
});
