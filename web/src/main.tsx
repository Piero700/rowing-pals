import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./tokens.css";
import "./inter-latin.css";
import "./dense-tokens.css";
import "./go.css";
import "./auth/auth.css";
import { App } from "./App";

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
