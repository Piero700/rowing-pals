import { render, screen } from "@testing-library/react";
import { CoachApp } from "./CoachApp";

test("showsSignInWhenSignedOut", () => {
  window.history.pushState({}, "", "/coach/");
  render(<CoachApp />);
  expect(screen.getByRole("heading", { name: "Sign in" })).toBeInTheDocument();
});
