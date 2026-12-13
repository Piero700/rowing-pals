import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { SignInScreen } from "../auth/SignInScreen";

/** The coach web app at rowingpals.com/coach. Task 0.2 moves the auth routes into a shared AuthRoutes. */
export function CoachApp() {
  return (
    <BrowserRouter basename="/coach">
      <Routes>
        <Route path="/sign-in" element={<SignInScreen />} />
        <Route path="*" element={<Navigate to="/sign-in" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
