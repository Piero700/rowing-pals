import { useState } from "react";
import { createBrowserRouter, createRoutesFromElements, Route, RouterProvider } from "react-router-dom";
import { AuthRoutes } from "../auth/AuthRoutes";
import { CoachGate } from "./CoachGate";

/** The coach web app at rowingpals.com/coach. A data router, so pages can use useBlocker (the unsaved-changes guard). */
export function CoachApp() {
  const [router] = useState(() =>
    createBrowserRouter(
      createRoutesFromElements(
        <>
          {AuthRoutes()}
          <Route path="/*" element={<CoachGate />} />
        </>,
      ),
      { basename: "/coach" },
    ),
  );
  return <RouterProvider router={router} />;
}
