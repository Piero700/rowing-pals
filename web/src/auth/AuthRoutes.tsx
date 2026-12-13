import { Route } from "react-router-dom";
import { CreateAccountScreen } from "./CreateAccountScreen";
import { ResetScreen } from "./ResetScreen";
import { SignInScreen } from "./SignInScreen";
import { VerifyCodeScreen } from "./VerifyCodeScreen";

/** The sign-in, create-account, verify and reset routes, shared by /go (App) and /coach (CoachApp). Call as a function: Routes only looks at its direct children. */
export function AuthRoutes() {
  return [
    <Route key="sign-in" path="/sign-in" element={<SignInScreen />} />,
    <Route key="create-account" path="/create-account" element={<CreateAccountScreen />} />,
    <Route key="verify" path="/verify" element={<VerifyCodeScreen />} />,
    <Route key="reset" path="/reset" element={<ResetScreen />} />,
  ];
}
