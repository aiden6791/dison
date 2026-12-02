import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { App } from "./App.js";
import "./styles/site.css";

const root = document.getElementById("root");

if (!root) {
  throw new Error("Missing website root");
}

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
