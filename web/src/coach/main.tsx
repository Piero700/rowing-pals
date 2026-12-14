import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../tokens.css";
import "@fontsource-variable/inter/wght.css";
import "./coach.css";
import "./coach-dense.css";
import { CoachApp } from "./CoachApp";

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");
createRoot(root).render(
  <StrictMode>
    <CoachApp />
  </StrictMode>,
);
