import { BrowserRouter, Route, Routes } from "react-router-dom";
import { AuthRoutes } from "../auth/AuthRoutes";
import { CoachGate } from "./CoachGate";

/** The coach web app at rowingpals.com/coach. */
export function CoachApp() {
  return (
    <BrowserRouter basename="/coach">
      <Routes>
        {AuthRoutes()}
        <Route path="/*" element={<CoachGate />} />
      </Routes>
    </BrowserRouter>
  );
}
